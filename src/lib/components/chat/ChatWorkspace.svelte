<script lang="ts">
	import { Chat } from '@ai-sdk/svelte';
	import { DefaultChatTransport } from 'ai';
	import type { ConversationChatStreamRequest } from '@purveyors/sdk';
	import EvidenceWorkspace from './EvidenceWorkspace.svelte';
	import ChatMessageList from '$lib/components/chat/ChatMessageList.svelte';
	import ChatComposer from '$lib/components/chat/ChatComposer.svelte';
	import ChatToolbar from '$lib/components/chat/ChatToolbar.svelte';
	import MemoryPanel from '$lib/components/chat/MemoryPanel.svelte';
	import { canvasStore } from '$lib/stores/canvasStore.svelte';
	import {
		buildToolCanvasDispatchPlan,
		extractBlockFromPart,
		extractCompanionBlocks,
		actionPlanStepExecutionId,
		buildSearchDataCacheThroughPart,
		messageHasPresentResults
	} from '$lib/services/blockExtractor';
	import { encodeCanvasState, CanvasSaveError } from '$lib/services/canvasPersistence';
	import {
		clearPendingCanvasSave,
		queueCanvasUnloadSave,
		replayPendingCanvasSaves
	} from '$lib/services/canvasUnloadPersistence';
	import {
		buildPersistedChatMessages,
		compactPersistedMessageForRetry
	} from '$lib/services/chatPersistence';
	import type { BlockAction, CanvasBlock } from '$lib/types/genui';
	import { getSuggestions } from '$lib/services/suggestionEngine';
	import { planHasActionableSteps, resolveReadyPlanSteps } from '$lib/services/actionPlans';
	import { loadCompareBrief, parseCompareIds } from '$lib/genui/loadCompareBrief';
	import { hasUserState } from '$lib/genui/catalog';
	import { compareSelection } from '$lib/stores/compareSelection.svelte';
	import { matchSlashCommand, getSlashCompletions } from '$lib/services/slashCommands';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onMount, tick } from 'svelte';
	import {
		workspaceStore,
		MessageSaveError,
		type Workspace,
		type WorkspaceMessage
	} from '$lib/stores/workspaceStore.svelte';
	import { workspaceMessageClientId } from './workspaceMessageIdentity';
	import { pageChatContext } from '$lib/stores/pageContextStore.svelte';
	import {
		applyAnalyticsSeedToInput,
		readChatSeedFromSearchParams
	} from '$lib/analytics/actionContext';
	import {
		classifyChatFailure,
		recoverInterruptedTurn,
		getInterruptedTurnStatus,
		hasFailedToolStep,
		isSilentToolOnlyCompletion,
		prepareChatRequestMessages,
		finalizedMessagesForUnload
	} from './chatRecovery';
	import {
		buildCherryConversationExport,
		cherryConversationExportFilename
	} from './cherryConversationExport';
	import type { CherryAgentName } from '$lib/cherry/identity';
	import { trackProfileStudioActivation } from '$lib/profileStudio/analytics';
	import {
		buildReferenceAttachmentRequest,
		buildProfileStudioHandoffRequest,
		readProfileStudioHandoff,
		type ReferenceAttachment,
		type ProfileStudioHandoff
	} from '$lib/profileStudio/chatAttachment';
	import {
		buildChatRequestMessage,
		readChatRequestContext,
		type ChatRequestContext
	} from '$lib/cherry/requestContext';
	import { describeCanvasForCherry } from './workspaceCanvasContext';
	import {
		clearIdempotencyKey,
		reserveIdempotencyKey,
		shouldRetainIdempotencyKey
	} from '$lib/idempotency';

	let {
		canUseChat,
		canUseMallardWorkspaces,
		agentName,
		variant = 'page',
		onCloseDrawer,
		initialWorkspaceData = null,
		ownerId = null
	} = $props<{
		canUseChat: boolean;
		canUseMallardWorkspaces: boolean;
		agentName: CherryAgentName;
		/**
		 * page: full /chat workbench with the resizable canvas split.
		 * drawer: chat-only pane (canvas reachable via overlay) for the
		 * app-wide Cherry drawer.
		 */
		variant?: 'page' | 'drawer';
		onCloseDrawer?: () => void;
		/**
		 * Server-prefetched workspace list + active conversation (chat page
		 * load). When present, mount skips the client fetch waterfall.
		 */
		initialWorkspaceData?: {
			workspaces: Workspace[];
			workspace: Workspace | null;
			messages: WorkspaceMessage[];
		} | null;
		ownerId?: string | null;
	}>();

	// ─── Context inclusion controls ────────────────
	let includeWorkspaceMemory = $state(true);
	let includeCanvasContext = $state(true);
	let includePageContext = $state(true);
	let includeUserMemoryDoc = $state(true);
	let excludedEntities = $state<string[]>([]);
	const entityKey = (entity: { type: string; id: number | string }) =>
		`entity:${entity.type}:${entity.id}`;
	$effect(() => {
		const currentEntityKeys = new Set(
			(pageChatContext.current?.entities ?? []).map((entity) => entityKey(entity))
		);
		const retainedExclusions = excludedEntities.filter((key) => currentEntityKeys.has(key));
		if (retainedExclusions.length !== excludedEntities.length)
			excludedEntities = retainedExclusions;
	});

	// ─── Persistent user memory document ───────────────────────────────────────
	let memoryPanelOpen = $state(false);
	let memoryDocExists = $state(false);
	let lastDreamedCount = 0;
	let lastSummarizedMessageCount = 0;

	onMount(() => {
		fetch('/api/memory')
			.then((res) => (res.ok ? res.json() : null))
			.then((data) => {
				if (data && typeof data.content === 'string' && data.content.trim().length > 0) {
					memoryDocExists = true;
				}
			})
			.catch(() => {});
	});

	// Dreaming: every ~16 messages, ask the server to fold durable facts from
	// the recent conversation into the persistent memory document. One model
	// call per pass; the endpoint enforces a cooldown.
	$effect(() => {
		const msgCount = chat.messages.length;
		if (isActive || msgCount < 8 || msgCount % 16 !== 0 || msgCount === lastDreamedCount) return;
		lastDreamedCount = msgCount;

		const recent = chat.messages
			.slice(-16)
			.map((msg) => ({
				role: msg.role,
				content: msg.parts
					.filter((p) => p.type === 'text')
					// eslint-disable-next-line @typescript-eslint/no-explicit-any
					.map((p: any) => p.text || '')
					.join('\n')
					.slice(0, 4000)
			}))
			.filter(
				(msg): msg is { role: 'user' | 'assistant'; content: string } =>
					(msg.role === 'user' || msg.role === 'assistant') && msg.content.trim().length > 0
			);
		if (recent.length < 4) return;

		fetch('/api/memory/dream', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ messages: recent })
		})
			.then((res) => {
				if (res.ok) memoryDocExists = true;
			})
			.catch(() => {});
	});

	interface ContextChip {
		id: string;
		label: string;
		detail: string;
		active: boolean;
	}

	let contextChips = $derived.by((): ContextChip[] => {
		const chips: ContextChip[] = [];
		if (memoryDocExists) {
			chips.push({
				id: 'usermemory',
				label: 'Memory',
				detail: 'Your persistent memory document, maintained across all conversations',
				active: includeUserMemoryDoc
			});
		}
		const ws = workspaceStore.currentWorkspace;
		if (ws?.context_summary) {
			chips.push({
				id: 'memory',
				label: 'Workspace memory',
				detail: ws.context_summary,
				active: includeWorkspaceMemory
			});
		}
		if (!canvasStore.isEmpty) {
			chips.push({
				id: 'canvas',
				label: `Canvas (${canvasStore.blockCount})`,
				detail: `${agentName} can use what is on your canvas`,
				active: includeCanvasContext
			});
		}
		const pageContext = pageChatContext.current;
		if (pageContext) {
			chips.push({
				id: 'page',
				label: `Viewing: ${pageContext.surface}`,
				detail: pageContext.summary,
				active: includePageContext
			});
		}
		if (pageContext && includePageContext) {
			for (const entity of pageContext.entities ?? []) {
				chips.push({
					id: entityKey(entity),
					label: entity.label,
					detail: `${entity.type.replaceAll('_', ' ')} in view on ${pageContext.surface}.`,
					active: !excludedEntities.includes(entityKey(entity))
				});
			}
		}
		return chips;
	});

	function toggleContextChip(id: ContextChip['id']) {
		if (id.startsWith('entity:'))
			excludedEntities = excludedEntities.includes(id)
				? excludedEntities.filter((key) => key !== id)
				: [...excludedEntities, id];
		else if (id === 'memory') includeWorkspaceMemory = !includeWorkspaceMemory;
		else if (id === 'canvas') includeCanvasContext = !includeCanvasContext;
		else if (id === 'usermemory') includeUserMemoryDoc = !includeUserMemoryDoc;
		else includePageContext = !includePageContext;
	}

	// Build workspace context for the AI system prompt
	function getWorkspaceContext() {
		const ws = workspaceStore.currentWorkspace;
		if (!ws) return undefined;

		// Describe every visible canvas block for the AI within the request bound.
		const canvasDescription = describeCanvasForCherry(canvasStore.visibleBlocks);

		return {
			id: ws.id,
			type: ws.type,
			includeMemory: includeWorkspaceMemory,
			canvasDescription: includeCanvasContext ? canvasDescription || undefined : undefined
		};
	}

	// ─── Chat error display ──────────────────────────────────────────────────
	let chatError = $state<string | null>(null);
	let chatCanRetry = $state(false);
	let workspaceReady = $state(false);
	let initializingWorkspace = $state(false);
	let workspaceInitError = $state<string | null>(null);
	let lastSubmittedPrompt = $state('');
	let lastSubmittedContext = $state<ChatRequestContext | null>(null);
	let lastSubmittedDraft = $state('');
	let lastSubmittedAttachment = $state<ReferenceAttachment | null>(null);
	let lastSubmittedHandoff = $state<ProfileStudioHandoff | null>(null);
	type ChatRequestBody = Omit<ConversationChatStreamRequest, 'messages'>;
	let lastSubmittedBody: ChatRequestBody | null = null;
	let retryPreservesComposerDraft = false;
	let draftEditedSinceSubmission = false;
	let profileStudioConversationPending = $state(false);
	let profileStudioHandoff = $state<ProfileStudioHandoff | null>(null);
	/** Composer values put back by a failed send, as opposed to a follow-up the member wrote. */
	let restoredSubmission: {
		draft: string;
		attachmentId: string | null;
		handoff: ProfileStudioHandoff | null;
	} | null = null;
	let pendingContinuationExecutionId = $state<string | null>(null);
	let activeContinuationExecutionId = $state<string | null>(null);
	type ContinuationContext = {
		workspaceId: string;
		lifecycleGeneration: number;
	};
	let chatLifecycleGeneration = 0;
	let activeContinuationContext: ContinuationContext | null = null;
	let queuedContinuations = $state<Array<{ executionId: string; context: ContinuationContext }>>(
		[]
	);

	function invalidateConversationState() {
		chatLifecycleGeneration += 1;
		pendingContinuationExecutionId = null;
		activeContinuationExecutionId = null;
		activeContinuationContext = null;
		queuedContinuations = [];
		lastSubmittedPrompt = '';
		lastSubmittedBody = null;
		retryPreservesComposerDraft = false;
		draftEditedSinceSubmission = false;
		restoredSubmission = null;
		lastSubmittedContext = null;
		lastSubmittedDraft = '';
		lastSubmittedAttachment = null;
		lastSubmittedHandoff = null;
		chatError = null;
		chatCanRetry = false;
	}

	function beginNewChatTurn(prompt: string, body: ChatRequestBody) {
		invalidateConversationState();
		lastSubmittedPrompt = prompt;
		lastSubmittedBody = body;
	}

	function captureContinuationContext(): ContinuationContext | null {
		const workspaceId = workspaceStore.currentWorkspaceId;
		return workspaceId ? { workspaceId, lifecycleGeneration: chatLifecycleGeneration } : null;
	}

	function isCurrentContinuationContext(
		context: ContinuationContext | null
	): context is ContinuationContext {
		return Boolean(
			context &&
				workspaceStore.currentWorkspaceId === context.workspaceId &&
				chatLifecycleGeneration === context.lifecycleGeneration
		);
	}

	function canContinue(context: ContinuationContext | null): context is ContinuationContext {
		return isCurrentContinuationContext(context) && !isActive && !isClearing;
	}

	function noteDraftInput() {
		draftEditedSinceSubmission = true;
	}
	let messageCountBeforeSubmission = $state<number | null>(null);
	let allowInterruptedRetention = true;
	let canvasPersistError = $state<string | null>(null);
	let messagePersistError = $state<string | null>(null);
	let displayedError = $derived(messagePersistError ?? canvasPersistError ?? chatError);

	function dismissDisplayedError() {
		if (messagePersistError) messagePersistError = null;
		else if (canvasPersistError) canvasPersistError = null;
		else chatError = null;
	}

	// ─── Vercel AI SDK Chat Instance ───────────────────────────────────────────
	// Single continuous conversation: only the most recent messages are sent to
	// the model; older context is carried by the conversation summary and the
	// persistent memory document.
	const CONTEXT_WINDOW_MESSAGES = 24;

	const chat = new Chat({
		transport: new DefaultChatTransport({
			api: '/api/chat',
			prepareSendMessagesRequest: ({ messages, body }) => ({
				body: {
					...(body ?? {}),
					messages: prepareChatRequestMessages(messages.slice(-CONTEXT_WINDOW_MESSAGES))
				}
			})
		}),
		onError: (error) => {
			console.error('Chat error:', error);
			const failure = classifyChatFailure(error);
			allowInterruptedRetention = failure.kind !== 'access';
			if (activeContinuationExecutionId) {
				pendingContinuationExecutionId = activeContinuationExecutionId;
				chatError =
					failure.kind === 'access'
						? failure.message
						: `Action completed, but ${agentName} couldn't continue. Retry to pick up where it left off.`;
				chatCanRetry = failure.retryable;
				return;
			}
			chatError = failure.message;
			chatCanRetry = failure.retryable;
			if (
				!retryPreservesComposerDraft &&
				!draftEditedSinceSubmission &&
				!inputMessage &&
				lastSubmittedPrompt
			) {
				// Never replace an attachment or handoff chosen while the request ran.
				const restoredAttachment = pendingReferenceAttachment ? null : lastSubmittedAttachment;
				const restoredHandoff = profileStudioHandoff ? null : lastSubmittedHandoff;
				inputMessage = lastSubmittedDraft;
				if (restoredAttachment) pendingReferenceAttachment = restoredAttachment;
				if (restoredHandoff) profileStudioHandoff = restoredHandoff;
				restoredSubmission = {
					draft: lastSubmittedDraft,
					attachmentId: restoredAttachment?.id ?? null,
					handoff: restoredHandoff
				};
			}
		},
		onFinish: ({ isAbort, isError }) => {
			const continuationExecutionId = activeContinuationExecutionId;
			// Stop only aborts the transport. Finalize after the SDK has settled so
			// late parser writes cannot overwrite the retained, append-only snapshot.
			if (isAbort || isError) {
				chat.messages = recoverInterruptedTurn(
					chat.messages,
					messageCountBeforeSubmission,
					isAbort ? 'stopped' : 'error',
					{ allowRetention: allowInterruptedRetention }
				);
			}
			const silentToolOnlyCompletion =
				!isAbort &&
				!isError &&
				isSilentToolOnlyCompletion(chat.messages, messageCountBeforeSubmission);
			if (silentToolOnlyCompletion) {
				// Read the attempt before recovery drops its unfinished steps.
				const failedStep = hasFailedToolStep(chat.messages, messageCountBeforeSubmission);
				chat.messages = recoverInterruptedTurn(
					chat.messages,
					messageCountBeforeSubmission,
					'error'
				);
				chatError = failedStep
					? "One step didn't complete, so Cherry couldn't finish the response. Retry the request."
					: 'Cherry finished its research without completing the response. Retry the request.';
				chatCanRetry = true;
			}
			if (continuationExecutionId) {
				if (isAbort || isError || silentToolOnlyCompletion) {
					pendingContinuationExecutionId = continuationExecutionId;
					if (isAbort) {
						chatError = `Action completed, but ${agentName}'s continuation was stopped. Retry to resume it.`;
						chatCanRetry = true;
					} else if (silentToolOnlyCompletion) {
						chatError = `Action completed, but ${agentName} didn't finish the follow-up. Retry to resume it.`;
					}
				} else {
					pendingContinuationExecutionId = null;
					chatError = null;
					chatCanRetry = false;
				}
				activeContinuationExecutionId = null;
				activeContinuationContext = null;
			}
			messageCountBeforeSubmission = null;
			allowInterruptedRetention = true;
			if (!isAbort && !isError && !silentToolOnlyCompletion && profileStudioConversationPending) {
				trackProfileStudioActivation('cherry_comparison_completed');
				profileStudioConversationPending = false;
			}
		}
	});

	async function initializeWorkspace() {
		initializingWorkspace = true;
		workspaceInitError = null;
		workspaceReady = false;
		try {
			const recoveredCanvasWorkspaceIds = await replayPendingCanvasSaves(ownerId);
			if (initialWorkspaceData) {
				const { workspaces: list, workspace, messages } = initialWorkspaceData;
				workspaceStore.hydrate(list, workspace ? { workspace, messages } : null);
				if (workspace) {
					if (recoveredCanvasWorkspaceIds.includes(workspace.id)) {
						if (!(await loadWorkspace(workspace.id))) {
							throw new Error(workspaceStore.error || 'Failed to reload recovered workspace');
						}
					} else {
						applyWorkspaceResult({ workspace, messages });
					}
					workspaceReady = true;
					return;
				}
			} else {
				await workspaceStore.loadWorkspaces();
				if (workspaceStore.error) throw new Error(workspaceStore.error);
			}

			if (workspaceStore.workspaces.length === 0) {
				const ws = await workspaceStore.createWorkspace('Coffee', 'general');
				if (!ws) throw new Error(workspaceStore.error || 'Failed to create workspace');
				if (!(await loadWorkspace(ws.id))) {
					throw new Error(workspaceStore.error || 'Failed to activate workspace');
				}
			} else {
				if (!(await loadWorkspace(workspaceStore.workspaces[0].id))) {
					throw new Error(workspaceStore.error || 'Failed to activate workspace');
				}
			}
			if (!workspaceStore.currentWorkspaceId) {
				throw new Error(workspaceStore.error || 'Failed to activate workspace');
			}
			workspaceReady = true;
		} catch (error) {
			workspaceInitError = error instanceof Error ? error.message : 'Workspace setup failed';
		} finally {
			initializingWorkspace = false;
		}
	}

	// Input state (not managed by Chat class - we control the textarea)
	let inputMessage = $state('');
	let pendingReferenceAttachment = $state<ReferenceAttachment | null>(null);
	let attachmentUploading = $state(false);
	let lastAnalyticsSeed = $state<string | null>(null);

	async function attachArtisanFile(file: File) {
		if (!canUseMallardWorkspaces || attachmentUploading) return;
		attachmentUploading = true;
		chatError = null;
		chatCanRetry = false;
		const payloadFingerprint = [
			file.name,
			file.size,
			file.lastModified,
			'Artisan chat reference'
		].join('|');
		const idempotencyKey = reserveIdempotencyKey(
			typeof sessionStorage === 'undefined' ? null : sessionStorage,
			ownerId,
			'chat-reference-upload',
			payloadFingerprint
		);
		try {
			const form = new FormData();
			form.set('file', file);
			form.set('title', 'Artisan chat reference');
			const response = await fetch('/api/reference-profiles', {
				method: 'POST',
				headers: { 'Idempotency-Key': idempotencyKey },
				body: form
			});
			const body = (await response.json().catch(() => null)) as {
				data?: { id?: string; title?: string };
				error?: string;
			} | null;
			if (!response.ok) {
				if (!shouldRetainIdempotencyKey(response.status))
					clearIdempotencyKey(
						storageForIdempotency(),
						ownerId,
						'chat-reference-upload',
						payloadFingerprint
					);
				throw new Error(body?.error || 'Unable to save this Artisan reference');
			}
			if (!body?.data?.id || !body.data.title)
				throw new Error('Unable to save this Artisan reference');
			clearIdempotencyKey(
				storageForIdempotency(),
				ownerId,
				'chat-reference-upload',
				payloadFingerprint
			);
			pendingReferenceAttachment = { id: body.data.id, title: body.data.title };
			trackProfileStudioActivation('artisan_file_accepted');
			trackProfileStudioActivation('reference_profile_saved');
		} catch (cause) {
			chatError = cause instanceof Error ? cause.message : 'Unable to save this Artisan reference';
		} finally {
			attachmentUploading = false;
		}
	}

	$effect(() => {
		const analyticsSeed = readChatSeedFromSearchParams(page.url.searchParams);
		const seedState = applyAnalyticsSeedToInput({
			canUseChat,
			incomingSeed: analyticsSeed,
			inputMessage,
			lastAnalyticsSeed
		});
		if (seedState.inputMessage !== inputMessage) inputMessage = seedState.inputMessage;
		if (seedState.lastAnalyticsSeed !== lastAnalyticsSeed) {
			lastAnalyticsSeed = seedState.lastAnalyticsSeed;
			if (page.url.searchParams.get('source') === 'profile-studio' && seedState.inputMessage) {
				profileStudioConversationPending = true;
				profileStudioHandoff = readProfileStudioHandoff(page.url.searchParams);
			}
		}
	});

	// ─── Workspace lifecycle ──────────────────────────────────────────────────
	onMount(() => {
		if (!canUseChat) return;

		// Capture workspace ID locally to ensure it's available in cleanup
		// even if store state hasn't synchronized yet
		let activeWorkspaceId: string | null = null;
		const unsubscribeWorkspace = $effect.root(() => {
			$effect(() => {
				activeWorkspaceId = workspaceStore.currentWorkspaceId;
			});
		});

		// beforeunload: persist state via sendBeacon (reliable during tab close/nav)
		const handleBeforeUnload = () => {
			const wsId = activeWorkspaceId;
			if (!wsId || !workspaceReady) return;
			const workspace = workspaceStore.currentWorkspace;
			// Save unsaved messages
			const savedCount = workspaceStore.getSavedMessageCount(wsId);
			const finalized = finalizedMessagesForUnload(
				chat.messages,
				messageCountBeforeSubmission,
				isActive
			);
			const newMessages = finalized.slice(savedCount);
			if (newMessages.length > 0) {
				const toSave = buildPersistedChatMessages(newMessages);
				navigator.sendBeacon(
					`/api/workspaces/${wsId}/messages`,
					new Blob(
						[
							JSON.stringify({
								expected_reset_epoch: workspace?.reset_epoch ?? 0,
								messages: toSave
							})
						],
						{ type: 'application/json' }
					)
				);
			}
			// Save canvas state (including pinned, minimized, focusBlockId). A rejected
			// beacon is retained for replay because large compressed canvases can exceed
			// the browser's keepalive budget even when they fit the server limit.
			try {
				queueCanvasUnloadSave(
					wsId,
					JSON.stringify({
						expected_reset_epoch: workspace?.reset_epoch ?? 0,
						expected_canvas_version: workspace?.canvas_version ?? 0,
						canvas_state: encodeCanvasState(buildCanvasStatePayload())
					}),
					ownerId
				);
			} catch {
				// Autosave reports terminal size failures. Never send a known-invalid beacon.
			}
		};
		window.addEventListener('beforeunload', handleBeforeUnload);

		// Load (or create) the single continuous conversation. Older multi-
		// workspace data stays intact; everything funnels into the first one.
		// Server-prefetched data (page variant) skips the fetch waterfall.
		void initializeWorkspace();

		return () => {
			window.removeEventListener('beforeunload', handleBeforeUnload);
			handleBeforeUnload(); // Save finalized turns only, never a mutable streamed row.
			void chat.stop(); // A detached workspace must not keep generating in the background.
			unsubscribeWorkspace(); // Clean up the workspace ID tracker
		};
	});

	async function loadWorkspace(workspaceId: string): Promise<boolean> {
		const result = await workspaceStore.switchWorkspace(workspaceId);
		if (!result) return false;
		applyWorkspaceResult(result);
		return workspaceStore.currentWorkspaceId === workspaceId;
	}

	function applyWorkspaceResult(result: { workspace: Workspace; messages: WorkspaceMessage[] }) {
		invalidateConversationState();
		// Workspace hydration must reset the shared canvas completely. User-facing
		// clears preserve pinned blocks, but restored workspaces should not inherit
		// pinned blocks from whatever canvas happened to be mounted before.
		chat.messages = [];
		canvasStore.resetAll();
		dispatchedParts = new Set();
		lastPersistedMessageCount = 0;
		messagePersistRetryAttempt = 0;
		messagePersistError = null;
		lastSummarizedMessageCount = 0;
		// Restore messages from persisted workspace
		if (result.messages.length > 0) {
			// Reconstruct UIMessage-compatible objects from saved messages
			const restored = result.messages.map((msg: WorkspaceMessage) => ({
				// The AI SDK message ID is part of an action card's durable execution
				// identity. The workspace row UUID is only a storage identifier.
				id: workspaceMessageClientId(msg),
				role: msg.role,
				parts:
					Array.isArray(msg.parts) && msg.parts.length > 0
						? msg.parts
						: [{ type: 'text', text: msg.content }],
				createdAt: new Date(msg.created_at),
				metadata: { workspaceRestored: true }
			}));
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			chat.messages = restored as any;
		}
		// Hydrated messages came from storage. The first post-hydration
		// ready-state effect should not treat them as newly authored messages.
		lastPersistedMessageCount = chat.messages.length;

		// A missing or empty canvas save is not proof that restored tool results were
		// dispatched. Leave those parts eligible for the ready-state effect so older
		// workspaces and failed canvas saves can rebuild their evidence links.
		const savedCanvasState = result.workspace.canvas_state;
		const hasSavedCanvasBlocks =
			savedCanvasState &&
			typeof savedCanvasState === 'object' &&
			'blocks' in savedCanvasState &&
			Array.isArray(savedCanvasState.blocks) &&
			savedCanvasState.blocks.some(
				(candidate) => candidate && typeof candidate === 'object' && 'block' in candidate
			);
		if (hasSavedCanvasBlocks) {
			// Prevent the effect from duplicating blocks represented by the restored canvas.
			for (const msg of result.messages) {
				if (msg.role !== 'assistant') continue;
				const parts = Array.isArray(msg.parts) ? msg.parts : [];
				for (const part of parts) {
					// eslint-disable-next-line @typescript-eslint/no-explicit-any
					const p = part as any;
					if (p?.type?.startsWith('tool-')) {
						const partKey = `${workspaceMessageClientId(msg)}-${p.toolCallId ?? p.toolName ?? p.type}`;
						dispatchedParts.add(partKey);
						// Also mark companion blocks
						const companions = extractCompanionBlocks(p);
						for (let ci = 0; ci < companions.length; ci++) {
							dispatchedParts.add(`${partKey}-companion-${ci}`);
						}
					}
				}
			}
		}

		// Restore canvas state (including pinned, minimized, focusBlockId)
		if (
			result.workspace.canvas_state &&
			typeof result.workspace.canvas_state === 'object' &&
			'blocks' in result.workspace.canvas_state
		) {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const cs = result.workspace.canvas_state as any;
			if (Array.isArray(cs.blocks)) {
				for (const cb of cs.blocks) {
					if (cb.block) {
						canvasStore.dispatch({
							type: 'add',
							block: cb.block,
							messageId: cb.messageId || '',
							title: cb.title,
							state:
								cb.state && typeof cb.state === 'object' && !Array.isArray(cb.state)
									? cb.state
									: undefined
						});
						// Restore pinned state
						if (cb.pinned) {
							const addedBlock = canvasStore.blocks[canvasStore.blocks.length - 1];
							if (addedBlock) {
								canvasStore.dispatch({ type: 'pin', blockId: addedBlock.id });
							}
						}
						// Restore minimized state
						if (cb.minimized) {
							const addedBlock = canvasStore.blocks[canvasStore.blocks.length - 1];
							if (addedBlock) {
								canvasStore.dispatch({ type: 'minimize', blockId: addedBlock.id });
							}
						}
					}
				}
			}
			// Restore focus selection (IDs regenerate, so match by position), then
			// the saved view layout last so it is the authoritative final state.
			if (cs.focusBlockId != null && typeof cs.focusBlockIndex === 'number') {
				const targetBlock = canvasStore.blocks[cs.focusBlockIndex];
				if (targetBlock) {
					canvasStore.dispatch({ type: 'focus', blockId: targetBlock.id });
				}
			}
			if (cs.layout) {
				canvasStore.dispatch({ type: 'layout', layout: cs.layout });
			}
		}

		// The canvas now mirrors storage; record its signature so the canvas
		// autosave effect doesn't treat the restore as a user edit and write back.
		lastCanvasSignature = canvasSignature();
		reconcileRestoredActionCards();
	}

	// Serialized canvas UI state (which blocks, their order, view layout, pinned/
	// minimized flags, AI titles, and focus). Shared by every save path so the
	// canvas reorganization a user sets up is restored verbatim on reload.
	function buildCanvasStatePayload() {
		const focusIdx = canvasStore.focusBlockId
			? canvasStore.blocks.findIndex((b: CanvasBlock) => b.id === canvasStore.focusBlockId)
			: -1;
		return {
			blocks: canvasStore.blocks.map((b: CanvasBlock) => ({
				block: b.block,
				messageId: b.messageId,
				pinned: b.pinned,
				minimized: b.minimized,
				title: b.title,
				...(b.state ? { state: b.state } : {})
			})),
			layout: canvasStore.layout,
			focusBlockId: canvasStore.focusBlockId,
			focusBlockIndex: focusIdx >= 0 ? focusIdx : undefined
		};
	}

	// Persist chat messages and canvas state to the current workspace. Autosave
	// calls are serialized through one queue so every save recalculates the
	// unsaved message slice after earlier `/messages` writes advance
	// workspaceStore's saved count, and older canvas writes cannot complete after
	// newer user layout changes.
	let currentPersist: Promise<void> | null = null;

	async function enqueuePersistence(task: () => Promise<void>) {
		const previousPersist = currentPersist;
		const nextPersist = (async () => {
			if (previousPersist) {
				await previousPersist.catch(() => undefined);
			}
			await task();
		})();

		currentPersist = nextPersist;
		nextPersist.then(
			() => {
				if (currentPersist === nextPersist) currentPersist = null;
			},
			() => {
				if (currentPersist === nextPersist) currentPersist = null;
			}
		);

		await nextPersist;
	}

	async function persistCurrentState() {
		const wsId = workspaceStore.currentWorkspaceId;
		if (!wsId) return;
		const canvasStatePayload = buildCanvasStatePayload();
		await enqueuePersistence(() => persistWorkspaceState(wsId, canvasStatePayload));
	}

	async function persistCanvasState(wsId: string) {
		const canvasStatePayload = buildCanvasStatePayload();
		await enqueuePersistence(async () => {
			const saved = await workspaceStore.saveCanvasState(wsId, canvasStatePayload);
			if (!saved)
				throw (
					workspaceStore.getCanvasSaveFailure(wsId) ?? new Error('Failed to persist canvas state')
				);
			clearPendingCanvasSave(wsId);
		});
	}

	async function persistWorkspaceState(
		wsId: string,
		canvasStatePayload: ReturnType<typeof buildCanvasStatePayload>
	) {
		// Save new messages (ones not yet persisted)
		const savedCount = workspaceStore.getSavedMessageCount(wsId);
		const newMessages = buildPersistedChatMessages(chat.messages.slice(savedCount));
		async function saveBatch(messages: typeof newMessages, compacted = false): Promise<void> {
			if (await workspaceStore.saveMessages(wsId, messages)) return;
			const failure =
				workspaceStore.getMessageSaveFailure(wsId) ?? new Error('Failed to persist messages');
			if (failure instanceof MessageSaveError && failure.status === 413) {
				if (messages.length > 1) {
					const midpoint = Math.floor(messages.length / 2);
					await saveBatch(messages.slice(0, midpoint));
					await saveBatch(messages.slice(midpoint));
					return;
				}
				if (!compacted) {
					await saveBatch([compactPersistedMessageForRetry(messages[0])], true);
					return;
				}
			}
			throw failure;
		}
		// A long action chain can create many large tool results before the debounce
		// fires. Append bounded batches so one oversized request cannot strand all
		// subsequent turns. The store advances its saved count after each success.
		let batch: typeof newMessages = [];
		let batchSize = 0;
		for (const message of newMessages) {
			const messageSize = JSON.stringify(message).length;
			if (batch.length && (batch.length >= 10 || batchSize + messageSize > 500_000)) {
				await saveBatch(batch);
				batch = [];
				batchSize = 0;
			}
			batch.push(message);
			batchSize += messageSize;
		}
		if (batch.length) await saveBatch(batch);

		// Save canvas state (layout, order, pinned, minimized, focus, titles)
		const canvasSaved = await workspaceStore.saveCanvasState(wsId, canvasStatePayload);
		if (!canvasSaved)
			throw (
				workspaceStore.getCanvasSaveFailure(wsId) ?? new Error('Failed to persist canvas state')
			);
		clearPendingCanvasSave(wsId);
	}

	// Auto-persist when streaming completes (fast debounce).
	//
	// The counter is updated inside the debounce callback, never in the effect
	// body. Writing a value that the effect also reads would re-invalidate the
	// effect synchronously; Svelte would then run the cleanup (clearTimeout)
	// before the timer could fire, silently cancelling every save. That bug
	// meant nothing reached the DB during a live session — messages only ever
	// persisted via the beforeunload beacon, which drops oversized payloads.
	let lastPersistedMessageCount = $state(0);
	let messagePersistRetryAttempt = $state(0);
	$effect(() => {
		const wsId = workspaceStore.currentWorkspaceId;
		const count = chat.messages.length;
		const retryAttempt = messagePersistRetryAttempt;
		if (!wsId || !workspaceReady || isActive || count === 0 || count === lastPersistedMessageCount)
			return;
		let retryTimeout: ReturnType<typeof setTimeout> | undefined;
		const timeout = setTimeout(() => {
			void persistCurrentState().then(
				() => {
					lastPersistedMessageCount = count;
					messagePersistRetryAttempt = 0;
					messagePersistError = null;
				},
				(error: unknown) => {
					if (error instanceof MessageSaveError && error.status === 413) {
						messagePersistError =
							'This conversation turn was rejected as too large, even after reducing it. Export the conversation before leaving this page.';
						return;
					}
					if (error instanceof CanvasSaveError && !error.retryable) {
						lastPersistedMessageCount = count;
						messagePersistRetryAttempt = 0;
						messagePersistError = null;
						return;
					}
					if (
						retryAttempt >= 2 &&
						workspaceStore.currentWorkspaceId === wsId &&
						workspaceStore.getSavedMessageCount(wsId) < count
					)
						messagePersistError = 'Conversation turns are not saving. Retrying in the background.';
					retryTimeout = setTimeout(
						() => (messagePersistRetryAttempt = retryAttempt + 1),
						Math.min(2000 * 2 ** retryAttempt, 30_000)
					);
				}
			);
		}, 500);
		return () => {
			clearTimeout(timeout);
			if (retryTimeout) clearTimeout(retryTimeout);
		};
	});

	// Compact fingerprint of the canvas UI structure (order, view layout, pin/
	// minimize, focus, titles) used to detect user reorganization independent of
	// the message stream.
	function canvasSignature(): string {
		return JSON.stringify({
			layout: canvasStore.layout,
			focus: canvasStore.focusBlockId,
			blocks: canvasStore.blocks.map((b: CanvasBlock) => ({
				t: b.block.type,
				a:
					b.block.type === 'action-card'
						? {
								id: b.block.data.executionId,
								status: b.block.data.status,
								result: b.block.data.result,
								error: b.block.data.error
							}
						: null,
				title: b.title ?? null,
				p: b.pinned,
				m: b.minimized,
				s: b.state ?? null
			}))
		});
	}

	// Autosave the canvas when the user reorganizes it (switching view layout,
	// pinning, minimizing, reordering) — these never change the message count, so
	// the message-driven autosave above would miss them and the layout would reset
	// on reload. lastCanvasSignature is a plain (non-reactive) tracker on purpose:
	// writing a reactive value the effect reads would re-invalidate the effect and
	// cancel its own debounced save.
	let lastCanvasSignature = '';
	let canvasPersistRetryAttempt = $state(0);
	$effect(() => {
		const wsId = workspaceStore.currentWorkspaceId;
		const signature = canvasSignature();
		const retryAttempt = canvasPersistRetryAttempt;
		if (!workspaceReady || !wsId || isActive) return;
		if (signature === lastCanvasSignature) {
			canvasPersistError = null;
			return;
		}
		let retryTimeout: ReturnType<typeof setTimeout> | undefined;
		const timeout = setTimeout(() => {
			void persistCanvasState(wsId).then(
				() => {
					lastCanvasSignature = signature;
					canvasPersistRetryAttempt = 0;
					canvasPersistError = null;
				},
				(error: unknown) => {
					if (error instanceof CanvasSaveError && !error.retryable) {
						canvasPersistError = error.message;
						return;
					}
					// Keep the canvas dirty and retry. The workspace ID and state are
					// re-read by the effect, so a delayed retry cannot leak state across
					// a workspace switch.
					if (retryAttempt >= 2) {
						canvasPersistError = 'Canvas changes are not saving. Retrying in the background.';
					}
					const retryDelay = Math.min(2000 * 2 ** retryAttempt, 30_000);
					retryTimeout = setTimeout(() => {
						canvasPersistRetryAttempt = retryAttempt + 1;
					}, retryDelay);
				}
			);
		}, 800);
		return () => {
			clearTimeout(timeout);
			if (retryTimeout) clearTimeout(retryTimeout);
		};
	});

	// Trigger context compaction after ~10 message pairs
	$effect(() => {
		const wsId = workspaceStore.currentWorkspaceId;
		if (!wsId || isActive) return;
		const msgCount = chat.messages.length;
		const savedCount = workspaceStore.getSavedMessageCount(wsId);
		if (
			msgCount === 0 ||
			msgCount % 20 !== 0 ||
			msgCount === lastSummarizedMessageCount ||
			savedCount < msgCount
		)
			return;
		lastSummarizedMessageCount = msgCount;
		void workspaceStore.triggerSummarize(wsId);
	});

	// Scroll management
	let chatContainer = $state<HTMLDivElement>();
	let chatContent: HTMLDivElement | undefined = $state();
	let shouldScrollToBottom = $state(true);
	let awayFromBottom = $state(false);
	let lastObservedScrollTop = 0;
	let scrollFrame: number | undefined;
	let lastSeenOutput = $state('');
	// Track visible text and tool progress, not bulky canvas payloads. Draft edits
	// never change this marker or count as new assistant output.
	let latestOutput = $derived.by(() => {
		const message = chat.messages.findLast((entry) => entry.role === 'assistant');
		if (!message) return '';
		return JSON.stringify([
			message.id,
			message.parts.map((part) => [
				part.type,
				'text' in part ? part.text : '',
				'state' in part ? part.state : '',
				'toolCallId' in part ? part.toolCallId : ''
			])
		]);
	});
	let hasNewOutput = $derived(latestOutput !== lastSeenOutput);

	function measureReadingPosition() {
		if (!chatContainer || !chatContainer.clientHeight) return;
		awayFromBottom =
			chatContainer.scrollHeight - chatContainer.clientHeight - chatContainer.scrollTop > 50;
	}

	function followLatestFrame() {
		if (scrollFrame !== undefined) return;
		scrollFrame = requestAnimationFrame(() => {
			scrollFrame = undefined;
			// Recheck at execution time: a user may have scrolled up or followed an
			// evidence link after the frame was scheduled.
			if (!shouldScrollToBottom || !chatContainer?.clientHeight) return;
			chatContainer.scrollTo({ top: chatContainer.scrollHeight, behavior: 'instant' });
			lastObservedScrollTop = chatContainer.scrollTop;
			measureReadingPosition();
		});
	}

	function pauseFollowing() {
		if (shouldScrollToBottom) lastSeenOutput = latestOutput;
		shouldScrollToBottom = false;
		if (scrollFrame !== undefined) cancelAnimationFrame(scrollFrame);
		scrollFrame = undefined;
	}

	$effect(() => {
		void latestOutput;
		void chat.messages.length;
		if (shouldScrollToBottom) {
			lastSeenOutput = latestOutput;
			followLatestFrame();
		}
	});

	$effect(() => {
		const container = chatContainer;
		const content = chatContent;
		if (!container || !content) return;
		// Covers late markdown/chart layout, composer growth, evidence resizing,
		// and reopening the retained drawer, not just incoming text chunks.
		const observer = new ResizeObserver(() => {
			measureReadingPosition();
			if (shouldScrollToBottom) followLatestFrame();
		});
		observer.observe(container);
		observer.observe(content);
		return () => {
			observer.disconnect();
			if (scrollFrame !== undefined) cancelAnimationFrame(scrollFrame);
			scrollFrame = undefined;
		};
	});

	function handleScroll() {
		if (!chatContainer?.clientHeight) return;
		measureReadingPosition();
		if (!awayFromBottom) {
			shouldScrollToBottom = true;
			lastSeenOutput = latestOutput;
		} else if (chatContainer.scrollTop < lastObservedScrollTop) {
			pauseFollowing();
		}
		lastObservedScrollTop = chatContainer.scrollTop;
	}

	async function jumpToLatest() {
		const restoreKeyboardFocus = document.activeElement?.closest('[data-jump-to-latest]');
		shouldScrollToBottom = true;
		lastSeenOutput = latestOutput;
		await tick();
		followLatestFrame();
		if (restoreKeyboardFocus) {
			const id = chat.messages.at(-1)?.id;
			if (id)
				chatContainer
					?.querySelector<HTMLElement>(`[id="msg-${CSS.escape(id)}"]`)
					?.focus({ preventScroll: true });
		}
	}

	let isActive = $derived(chat.status === 'streaming' || chat.status === 'submitted');
	let isClearing = $state(false);

	// Context-aware suggestions available from the composer
	let suggestions = $derived(
		getSuggestions(
			workspaceStore.currentWorkspace?.type || 'general',
			canvasStore.blocks,
			chat.messages.length > 0,
			{ canUseMallardWorkspaces }
		)
	);
	let pendingCanvasActions = $derived(
		canvasStore.blocks.filter(
			(entry) =>
				entry.block.type === 'action-card' &&
				(entry.block.data.status === 'proposed' || entry.block.data.status === 'failed')
		)
	);

	// ─── Canvas panel state ──────────────────────────────────────────────────
	let canvasOpen = $state(false);
	let dividerDragging = $state(false);
	let chatWidthPercent = $state(60); // Chat takes 60% by default
	let evidenceExpanded = $state(false);
	let wideViewport = $state(false);
	let evidenceOverlay = $derived(variant === 'drawer' || !wideViewport || evidenceExpanded);
	let evidenceTrigger: HTMLElement | null = null;

	onMount(() => {
		const media = window.matchMedia('(min-width: 1024px)');
		const update = () => {
			wideViewport = media.matches;
		};
		update();
		media.addEventListener('change', update);
		return () => media.removeEventListener('change', update);
	});

	function openEvidence() {
		if (!canvasOpen)
			evidenceTrigger =
				document.activeElement instanceof HTMLElement ? document.activeElement : null;
		canvasOpen = true;
	}

	async function closeEvidence() {
		canvasOpen = false;
		evidenceExpanded = false;
		await tick();
		if (evidenceTrigger?.isConnected) evidenceTrigger.focus({ preventScroll: true });
	}

	async function returnToMessage(messageId: string) {
		await closeEvidence();
		scrollToMessage(messageId);
		const message = chatContainer?.querySelector<HTMLElement>(
			`[id="msg-${CSS.escape(messageId)}"]`
		);
		message?.focus({ preventScroll: true });
	}

	// Track which message IDs have been dispatched to canvas (to avoid duplicates)
	let dispatchedParts = $state(new Set<string>());

	// Dispatch blocks to canvas when streaming completes for a message
	$effect(() => {
		if (isActive) return; // Wait until streaming stops

		for (const [messageIndex, message] of chat.messages.entries()) {
			if (message.role !== 'assistant' || getInterruptedTurnStatus(message.parts)) continue;

			const hasPR = messageHasPresentResults(message.parts);

			for (const [partIndex, part] of message.parts.entries()) {
				if (!part.type.startsWith('tool-')) continue;

				// eslint-disable-next-line @typescript-eslint/no-explicit-any
				const p = part as any;
				const partKey = `${message.id}-${p.toolCallId ?? p.toolName ?? part.type}`;
				if (dispatchedParts.has(partKey)) continue;

				// present_results may reference earlier search output, but never later parts.
				// Building the cache through this part prevents a presentation from resolving
				// against a search that appears later in the same assistant message.
				const searchDataCache = hasPR
					? buildSearchDataCacheThroughPart(chat.messages, messageIndex, partIndex)
					: undefined;
				const extractorOptions = {
					searchDataCache,
					hasPresentResults: hasPR,
					messageId: message.id,
					allowExecutionIdSynthesis: false
				};
				// New live proposals persist their durable key inside the tool output.
				// Restored legacy proposals intentionally remain without one (ADR 011):
				// pre-migration cards must be re-proposed, not resurrected as executable.
				const isRestoredMessage = Boolean(
					// eslint-disable-next-line @typescript-eslint/no-explicit-any
					(message as any)?.metadata?.workspaceRestored
				);
				if (!isRestoredMessage && p.output?.action_card && !p.output.action_card.executionId) {
					p.output.action_card.executionId = `${message.id}:${String(p.toolCallId ?? p.toolName ?? part.type)}`;
				}
				if (!isRestoredMessage && Array.isArray(p.output?.action_plan?.steps)) {
					p.output.action_plan.steps.forEach((step: Record<string, unknown>, index: number) => {
						if (step && typeof step === 'object' && !step.executionId)
							step.executionId = actionPlanStepExecutionId(
								message.id,
								String(p.toolCallId ?? p.toolName ?? part.type),
								(step.plan as { step?: number } | undefined)?.step ?? index + 1
							);
					});
				}
				const block = extractBlockFromPart(p, extractorOptions);

				const dispatchPlan = buildToolCanvasDispatchPlan(p, block, message.id);
				if (dispatchPlan.mutations) {
					for (const mutation of dispatchPlan.mutations) canvasStore.dispatch(mutation, 'agent');
					dispatchedParts.add(partKey);
				} else if (dispatchPlan.handledWithoutCanvas) {
					// Cache-miss/error presentations intentionally render inline only. Mark them
					// handled so a later completed turn cannot revisit this old part.
					dispatchedParts.add(partKey);
				} else if (dispatchPlan.canvasBlocks.length > 0) {
					// Non-present_results tools: auto-add the primary block, then companions.
					canvasStore.dispatch(
						{
							type: 'add',
							block: dispatchPlan.canvasBlocks[0],
							messageId: message.id
						},
						'agent'
					);
					dispatchedParts.add(partKey);

					for (let ci = 1; ci < dispatchPlan.canvasBlocks.length; ci++) {
						const companionKey = `${partKey}-companion-${ci - 1}`;
						if (!dispatchedParts.has(companionKey)) {
							canvasStore.dispatch(
								{
									type: 'add',
									block: dispatchPlan.canvasBlocks[ci],
									messageId: message.id
								},
								'agent'
							);
							dispatchedParts.add(companionKey);
						}
					}
				}
			}
		}
	});

	// ─── Divider drag handling ────────────────────────────────────────────────
	function startDividerDrag(e: MouseEvent) {
		e.preventDefault();
		dividerDragging = true;

		const onMove = (ev: MouseEvent) => {
			const container = (e.target as HTMLElement)?.closest('.chat-canvas-container');
			if (!container) return;
			const rect = container.getBoundingClientRect();
			const percent = ((ev.clientX - rect.left) / rect.width) * 100;
			chatWidthPercent = Math.max(35, Math.min(70, percent));
		};

		const onUp = () => {
			dividerDragging = false;
			window.removeEventListener('mousemove', onMove);
			window.removeEventListener('mouseup', onUp);
		};

		window.addEventListener('mousemove', onMove);
		window.addEventListener('mouseup', onUp);
	}

	// ─── Block action handler ─────────────────────────────────────────────────
	function handleBlockAction(action: BlockAction) {
		if (action.type === 'navigate') {
			goto(action.url);
		} else if (action.type === 'focus-canvas-block') {
			canvasStore.dispatch({ type: 'focus', blockId: action.blockId });
			openEvidence();
		} else if (action.type === 'scroll-to-message') {
			scrollToMessage(action.messageId);
		}
	}

	function scrollToMessage(messageId: string) {
		const el = chatContainer?.querySelector<HTMLElement>(`[id="msg-${CSS.escape(messageId)}"]`);
		if (el && chatContainer) {
			pauseFollowing();
			el.scrollIntoView({ behavior: 'instant', block: 'start' });
			el.classList.add('message-highlight');
			setTimeout(() => el.classList.remove('message-highlight'), 2000);
		}
	}

	// ─── Action Card Execution ───────────────────────────────────────────────
	/** Patch the tool-output card (single or plan step) that owns an execution ID. */
	function updateChatActionCard(executionId: string, patch: Record<string, unknown>) {
		const patchCard = (card: unknown) =>
			card && typeof card === 'object' && 'executionId' in card && card.executionId === executionId
				? { ...card, ...patch }
				: card;
		chat.messages = chat.messages.map((message) => ({
			...message,
			parts: message.parts.map((part) => {
				const output = 'output' in part ? part.output : undefined;
				if (!output || typeof output !== 'object') return part;
				if ('action_card' in output) {
					const card = patchCard(output.action_card);
					if (card === output.action_card) return part;
					return { ...part, output: { ...output, action_card: card } } as typeof part;
				}
				const plan =
					'action_plan' in output && output.action_plan && typeof output.action_plan === 'object'
						? (output.action_plan as { steps?: unknown })
						: undefined;
				if (!plan || !Array.isArray(plan.steps)) return part;
				const steps = plan.steps.map(patchCard);
				if (steps.every((step, index) => step === (plan.steps as unknown[])[index])) return part;
				return {
					...part,
					output: { ...output, action_plan: { ...plan, steps } }
				} as typeof part;
			})
		}));
	}

	function markChatActionCompleted(executionId: string, result: unknown) {
		updateChatActionCard(executionId, { status: 'success', result });
	}

	/** Fill and unlock the plan's waiting steps whose prerequisites have succeeded. */
	function unlockReadyPlanSteps(planId: string) {
		for (const ready of resolveReadyPlanSteps(canvasStore.blocks, planId)) {
			canvasStore.dispatch({
				type: 'update-action',
				blockId: ready.blockId,
				data: { status: 'proposed', fields: ready.fields }
			});
			if (ready.executionId)
				updateChatActionCard(ready.executionId, { status: 'proposed', fields: ready.fields });
		}
	}

	/**
	 * After a plan step succeeds, fill and unlock the steps that were waiting on
	 * it. Returns true while the user can still act on a step, in which case the
	 * next card is already in front of the user and no model turn is needed.
	 * A plan left with only unresolvable waiting steps returns false so the
	 * model continuation can recover.
	 */
	function advanceActionPlan(executionId: string): boolean {
		const card = canvasStore.blocks.find(
			(entry) => entry.block.type === 'action-card' && entry.block.data.executionId === executionId
		)?.block;
		const planId = card?.type === 'action-card' ? card.data.plan?.planId : undefined;
		if (!planId) return false;
		unlockReadyPlanSteps(planId);
		return planHasActionableSteps(canvasStore.blocks, planId);
	}

	/**
	 * Restored messages carry each card as it was first appended; message
	 * autosave never rewrites them. The saved canvas holds what actually
	 * executed, so merge its action-card state back into the tool outputs that
	 * later requests replay, and unlock plan steps whose prerequisites finished.
	 */
	function reconcileRestoredActionCards() {
		const planIds = new Set<string>();
		for (const entry of canvasStore.blocks) {
			if (entry.block.type !== 'action-card') continue;
			const data = entry.block.data;
			if (data.plan?.planId) planIds.add(data.plan.planId);
			if (!data.executionId || data.status === 'executing') continue;
			updateChatActionCard(data.executionId, {
				status: data.status,
				fields: data.fields,
				...(data.result !== undefined ? { result: data.result } : {})
			});
		}
		for (const planId of planIds) unlockReadyPlanSteps(planId);
	}

	async function executeAction(
		executionId: string,
		actionType: string,
		fields: Record<string, unknown>,
		blockId?: string
	) {
		if (!executionId)
			throw new Error(
				`This action predates durable execution IDs. Run it through ${agentName} again to create a current proposal.`
			);
		const continuationContext = captureContinuationContext();
		if (blockId) {
			const card = canvasStore.blocks.find((b) => b.id === blockId)?.block;
			const persistedFields =
				card?.type === 'action-card'
					? card.data.fields.map((field) => ({ ...field, value: fields[field.key] }))
					: undefined;
			canvasStore.dispatch({
				type: 'update-action',
				blockId,
				data: { status: 'executing', fields: persistedFields }
			});
		}
		const controller = new AbortController();
		const timeoutId = setTimeout(() => controller.abort(), 30000);

		try {
			const response = await fetch('/api/chat/execute-action', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ executionId, actionType, fields }),
				signal: controller.signal
			});

			clearTimeout(timeoutId);

			if (!response.ok) {
				const data = await response.json().catch(() => ({ error: 'Unknown error' }));
				throw new Error(data.error || 'Action execution failed');
			}

			const result = await response.json();
			markChatActionCompleted(executionId, result);
			if (blockId) {
				canvasStore.dispatch({
					type: 'update-action',
					blockId,
					data: { status: 'success', result, error: undefined }
				});
				const wsId = workspaceStore.currentWorkspaceId;
				// The business write already committed via /api/chat/execute-action.
				// A follow-up canvas-save failure must not flip the card back to
				// `failed` or re-throw into the execution catch below; that would
				// misreport a successful inventory/roast/sale write and invite a
				// duplicate retry. Persist best-effort and log on failure instead.
				if (wsId)
					void persistCanvasState(wsId).catch((persistErr) => {
						console.error(
							'Canvas persistence failed after a successful action execution; ' +
								'the action already committed and remains marked success.',
							persistErr
						);
					});
			}
			const planContinues = advanceActionPlan(executionId);
			if (!planContinues && isCurrentContinuationContext(continuationContext))
				queueConfirmedActionContinuation(executionId, continuationContext);
			return result;
		} catch (err) {
			clearTimeout(timeoutId);
			const actionError =
				err instanceof DOMException && err.name === 'AbortError'
					? new Error('Action timed out after 30 seconds')
					: (err as Error);
			if (blockId) {
				canvasStore.dispatch({
					type: 'update-action',
					blockId,
					data: { status: 'failed', error: actionError.message }
				});
			}
			throw actionError;
		}
	}

	// ─── Slash command completions ────────────────────────────────────────────
	let slashCompletions = $derived(getSlashCompletions(inputMessage, canUseMallardWorkspaces));

	// ─── Page context (what the user is looking at elsewhere in the app) ──────
	// Snapshotted at send time. The server builds a fresh prompt for every turn,
	// so opted-in context must accompany every request.

	function buildSendBody(): ChatRequestBody {
		const body: ChatRequestBody = { workspaceContext: getWorkspaceContext() };
		if (!includeUserMemoryDoc) body.includeUserMemory = false;
		const context = includePageContext ? pageChatContext.current : null;
		if (context)
			body.pageContext = {
				...context,
				entities: context.entities?.filter(
					(entity) => !excludedEntities.includes(entityKey(entity))
				)
			};
		return body;
	}

	function storageForIdempotency() {
		return typeof sessionStorage === 'undefined' ? null : sessionStorage;
	}

	function queueConfirmedActionContinuation(executionId: string, context: ContinuationContext) {
		if (
			activeContinuationExecutionId === executionId ||
			pendingContinuationExecutionId === executionId ||
			queuedContinuations.some((entry) => entry.executionId === executionId)
		)
			return;
		queuedContinuations = [...queuedContinuations, { executionId, context }];
	}

	// One Chat transport owns the stream. Completed writes wait in commit order until
	// the current turn finishes; a failed continuation holds the queue for Retry.
	$effect(() => {
		if (
			!queuedContinuations.length ||
			isActive ||
			isClearing ||
			activeContinuationExecutionId ||
			pendingContinuationExecutionId
		)
			return;
		const next = queuedContinuations[0];
		queuedContinuations = queuedContinuations.slice(1);
		if (isCurrentContinuationContext(next.context))
			void continueAfterConfirmedAction(next.executionId, next.context);
	});

	async function continueAfterConfirmedAction(
		executionId: string,
		continuationContext: ContinuationContext
	) {
		if (!canContinue(continuationContext)) return;
		pendingContinuationExecutionId = executionId;
		activeContinuationExecutionId = executionId;
		activeContinuationContext = continuationContext;
		retryPreservesComposerDraft = true;
		chatError = null;
		chatCanRetry = false;
		shouldScrollToBottom = true;
		messageCountBeforeSubmission = chat.messages.length;
		try {
			await chat.sendMessage(undefined, {
				body: {
					...buildSendBody(),
					completedAction: { executionId }
				}
			});
		} catch {
			// Chat owns error classification and retry presentation through onError.
		} finally {
			if (activeContinuationContext === continuationContext) messageCountBeforeSubmission = null;
		}
	}

	// ─── Send Message ──────────────────────────────────────────────────────────
	async function sendMessage() {
		if (
			(!inputMessage.trim() && !pendingReferenceAttachment) ||
			isActive ||
			isClearing ||
			!workspaceReady ||
			attachmentUploading
		)
			return;

		const attachment = pendingReferenceAttachment;
		const handoff = profileStudioHandoff;
		const request = attachment
			? buildReferenceAttachmentRequest(inputMessage, attachment)
			: handoff
				? buildProfileStudioHandoffRequest(inputMessage, handoff)
				: { text: inputMessage.trim(), context: null };
		const { text, context } = request;
		const cmd = context ? null : matchSlashCommand(text, canUseMallardWorkspaces);

		// Local canvas commands are not new chat turns and must retain a failed
		// confirmed action's continuation retry state.
		if (cmd && !cmd.chatText) {
			inputMessage = '';
			if (cmd.action === 'clear-canvas') {
				// Unpinned blocks with typed-in state (checklists, notes) are not recoverable.
				const losing = canvasStore.blocks.filter((b) => !b.pinned && hasUserState(b.state)).length;
				if (
					losing === 0 ||
					window.confirm(
						`Clearing the canvas discards notes and checklist progress in ${losing} unpinned view${losing === 1 ? '' : 's'}. Pin them to keep them. Clear anyway?`
					)
				)
					canvasStore.clearAll();
			} else if (cmd.action === 'compare') {
				const typed = parseCompareIds(text.trim().slice(cmd.name.length));
				const ids = typed.length > 0 ? typed : compareSelection.items.map((item) => item.id);
				void loadCompareBrief(ids).then((result) => {
					canvasStore.dispatch({
						type: 'add',
						block: result.block,
						messageId: '',
						title: result.ok ? 'Sourcing brief' : undefined
					});
				});
			} else if (cmd.action === 'pin-focused') {
				const fid = canvasStore.focusBlockId;
				if (fid) canvasStore.dispatch({ type: 'pin', blockId: fid });
			} else if (cmd.action === 'unpin-focused') {
				const fid = canvasStore.focusBlockId;
				if (fid) canvasStore.dispatch({ type: 'unpin', blockId: fid });
			}
			return;
		}

		const body = buildSendBody();
		const submittedPrompt = cmd?.chatText ?? text;
		beginNewChatTurn(submittedPrompt, body);
		lastSubmittedContext = context;
		lastSubmittedDraft = inputMessage.trim();
		lastSubmittedAttachment = attachment;
		lastSubmittedHandoff = handoff;
		retryPreservesComposerDraft = false;
		chatError = null;
		chatCanRetry = false;
		inputMessage = '';
		pendingReferenceAttachment = null;
		profileStudioHandoff = null;
		shouldScrollToBottom = true;

		messageCountBeforeSubmission = chat.messages.length;
		await chat.sendMessage(
			cmd?.chatText ? { text: cmd.chatText } : buildChatRequestMessage(text, context),
			{ body }
		);
		messageCountBeforeSubmission = null;
	}

	function stopResponse() {
		void chat.stop();
		// Keep the submission boundary until onFinish finalizes partial evidence.
	}

	/** Retry resends the failed request, so values a failure restored must not stay ready to send. */
	function clearRestoredSubmission(): boolean {
		const restored = restoredSubmission;
		restoredSubmission = null;
		if (!restored) return false;
		const draftCleared = !draftEditedSinceSubmission && inputMessage === restored.draft;
		if (draftCleared) inputMessage = '';
		if (restored.attachmentId && pendingReferenceAttachment?.id === restored.attachmentId)
			pendingReferenceAttachment = null;
		const handoff = profileStudioHandoff;
		if (
			restored.handoff &&
			handoff?.leftKind === restored.handoff.leftKind &&
			handoff.leftId === restored.handoff.leftId &&
			handoff.rightKind === restored.handoff.rightKind &&
			handoff.rightId === restored.handoff.rightId
		)
			profileStudioHandoff = null;
		return draftCleared;
	}

	async function retryLastResponse() {
		if (isActive || isClearing || !workspaceReady) return;
		if (pendingContinuationExecutionId) {
			const continuationContext = captureContinuationContext();
			if (continuationContext)
				await continueAfterConfirmedAction(pendingContinuationExecutionId, continuationContext);
			return;
		}
		if (!lastSubmittedPrompt) return;
		// Retry belongs to the failed request, never to a follow-up being drafted.
		// When the composer only held the restored request, a failed retry may
		// restore it again.
		retryPreservesComposerDraft = !clearRestoredSubmission();
		chatError = null;
		chatCanRetry = false;
		shouldScrollToBottom = true;
		messageCountBeforeSubmission = chat.messages.length;
		await chat.sendMessage(buildChatRequestMessage(lastSubmittedPrompt, lastSubmittedContext), {
			body: lastSubmittedBody ?? buildSendBody()
		});
		messageCountBeforeSubmission = null;
	}

	async function askAgainFromAssistantMessage(messageId: string) {
		if (isActive || isClearing || !workspaceReady) return;
		const assistantIndex = chat.messages.findIndex(
			(message) => message.id === messageId && message.role === 'assistant'
		);
		if (assistantIndex < 1) return;

		const userMessage = chat.messages
			.slice(0, assistantIndex)
			.findLast((message) => message.role === 'user');
		const prompt = userMessage?.parts
			.filter((part) => part.type === 'text')
			.map((part) => part.text)
			.join('\n')
			.trim();
		if (!prompt) return;
		// The originating attachment or selection identities travel with the new turn.
		const context =
			userMessage?.parts.map(readChatRequestContext).find((candidate) => candidate !== null) ??
			null;

		// This is deliberately a new turn, not response regeneration. Send the
		// originating request directly so an unsent composer draft remains intact.
		const body = buildSendBody();
		beginNewChatTurn(prompt, body);
		lastSubmittedDraft = inputMessage.trim();
		lastSubmittedAttachment = pendingReferenceAttachment;
		lastSubmittedHandoff = profileStudioHandoff;
		lastSubmittedContext = context;
		retryPreservesComposerDraft = true;
		restoredSubmission = null;
		chatError = null;
		chatCanRetry = false;
		shouldScrollToBottom = true;
		messageCountBeforeSubmission = chat.messages.length;
		await chat.sendMessage(buildChatRequestMessage(prompt, context), { body });
		messageCountBeforeSubmission = null;
	}

	// ─── Export / Clear ────────────────────────────────────────────────────────
	function exportConversation() {
		const exportedAt = new Date();
		const markdown = buildCherryConversationExport(chat.messages, exportedAt);

		const blob = new Blob([markdown], { type: 'text/markdown' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = cherryConversationExportFilename(exportedAt);
		document.body.appendChild(a);
		a.click();
		document.body.removeChild(a);
		URL.revokeObjectURL(url);
	}

	async function clearConversation() {
		if (isClearing || isActive || !confirm('Are you sure you want to clear the conversation?'))
			return;
		const wsId = workspaceStore.currentWorkspaceId;
		if (!wsId) return;
		isClearing = true;
		invalidateConversationState();
		try {
			await enqueuePersistence(async () => {
				const response = await fetch(`/api/workspaces/${wsId}/messages`, {
					method: 'DELETE',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({
						expected_reset_epoch: workspaceStore.currentWorkspace?.reset_epoch ?? 0
					})
				});
				if (!response.ok) throw new Error('Failed to clear the saved conversation');
				workspaceStore.applyClearResult(wsId, await response.json());
				workspaceStore.resetSavedMessageCount(wsId);
			});
			chat.messages = [];
			dispatchedParts = new Set();
			lastPersistedMessageCount = 0;
			messagePersistRetryAttempt = 0;
			messagePersistError = null;
			canvasPersistError = null;
		} catch (err) {
			canvasPersistError = (err as Error).message;
		} finally {
			isClearing = false;
		}
	}
</script>

{#snippet workspaceActions()}
	<ChatToolbar
		{agentName}
		{variant}
		{canvasOpen}
		{onCloseDrawer}
		hasMessages={chat.messages.length > 0}
		onOpenMemory={() => (memoryPanelOpen = true)}
		onToggleCanvas={() => (canvasOpen ? closeEvidence() : openEvidence())}
		onExport={exportConversation}
		onClear={clearConversation}
		clearDisabled={isActive || isClearing}
	/>
{/snippet}

<div class="flex h-full min-h-0 min-w-0 flex-col bg-surface-canvas">
	{#if variant === 'drawer'}
		<div inert={canvasOpen && evidenceOverlay}>{@render workspaceActions()}</div>
	{/if}
	<div class="chat-canvas-container flex min-h-0 flex-1 overflow-hidden">
		<div
			class="chat-pane flex min-w-0 flex-col overflow-hidden"
			inert={canvasOpen && evidenceOverlay}
			style="--chat-width: {canvasOpen && !evidenceOverlay ? chatWidthPercent : 100}%;"
		>
			<div class="relative flex min-h-0 flex-1 flex-col">
				<ChatMessageList
					{agentName}
					{chat}
					{isActive}
					continuationStartIndex={activeContinuationExecutionId
						? messageCountBeforeSubmission
						: null}
					{canUseMallardWorkspaces}
					bind:containerEl={chatContainer}
					bind:contentEl={chatContent}
					onScroll={handleScroll}
					onBlockAction={handleBlockAction}
					onExecuteAction={executeAction}
					onExampleSelect={(text) => (inputMessage = text)}
					onAskAgainMessage={askAgainFromAssistantMessage}
					messageActionsDisabled={isActive || isClearing || !workspaceReady}
				/>
				{#if !shouldScrollToBottom && awayFromBottom}
					<div class="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">
						<button
							type="button"
							data-jump-to-latest
							onclick={jumpToLatest}
							class="pointer-events-auto flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface-raised px-4 text-sm text-ink shadow-md hover:border-accent focus-visible:ring-2 focus-visible:ring-accent"
						>
							<span aria-hidden="true">↓</span>
							<span>{hasNewOutput ? 'New output · Jump to latest' : 'Jump to latest'}</span>
						</button>
					</div>
				{/if}
				<span class="sr-only" role="status"
					>{!shouldScrollToBottom && awayFromBottom && hasNewOutput
						? 'New output below.'
						: ''}</span
				>
			</div>
			<ChatComposer
				{agentName}
				bind:inputMessage
				{isActive}
				{isClearing}
				pendingActionTabs={pendingCanvasActions
					.filter((entry) => entry.block.type === 'action-card')
					.map((entry) => ({
						id: entry.id,
						summary: entry.block.type === 'action-card' ? entry.block.data.summary : '',
						failed: entry.block.type === 'action-card' && entry.block.data.status === 'failed'
					}))}
				onOpenPendingAction={(id) => handleBlockAction({ type: 'focus-canvas-block', blockId: id })}
				onDraftInput={noteDraftInput}
				actions={variant === 'page' ? workspaceActions : undefined}
				{suggestions}
				{slashCompletions}
				chatError={displayedError}
				chatCanRetry={messagePersistError || canvasPersistError ? false : chatCanRetry}
				workspaceError={workspaceInitError}
				{workspaceReady}
				{initializingWorkspace}
				canAttachReferences={canUseMallardWorkspaces}
				referenceAttachment={pendingReferenceAttachment}
				{attachmentUploading}
				onAttachFile={attachArtisanFile}
				onRemoveAttachment={() => (pendingReferenceAttachment = null)}
				{contextChips}
				onToggleChip={toggleContextChip}
				onSend={sendMessage}
				onStop={stopResponse}
				onRetry={retryLastResponse}
				onRetryWorkspace={initializeWorkspace}
				onDismissError={dismissDisplayedError}
			/>
		</div>
		{#if canvasOpen && !evidenceOverlay}
			<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
			<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
			<div
				class="w-1.5 shrink-0 cursor-col-resize bg-line/60 hover:bg-accent/40 focus:bg-accent/40 focus:outline-none"
				class:bg-accent={dividerDragging}
				role="separator"
				tabindex="0"
				aria-label="Conversation width"
				aria-orientation="vertical"
				aria-valuemin="35"
				aria-valuemax="70"
				aria-valuenow={Math.round(chatWidthPercent)}
				onmousedown={startDividerDrag}
				onkeydown={(e) => {
					if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
						e.preventDefault();
						chatWidthPercent =
							e.key === 'Home'
								? 35
								: e.key === 'End'
									? 70
									: Math.max(
											35,
											Math.min(70, chatWidthPercent + (e.key === 'ArrowRight' ? 5 : -5))
										);
					}
				}}
			></div>
		{/if}
		<EvidenceWorkspace
			open={canvasOpen}
			overlay={evidenceOverlay}
			expanded={evidenceExpanded}
			canExpand={variant === 'page' && wideViewport}
			onClose={closeEvidence}
			onToggleExpand={() => (evidenceExpanded = !evidenceExpanded)}
			onAction={handleBlockAction}
			onScrollToMessage={returnToMessage}
			onExecuteAction={executeAction}
		/>
	</div>
</div>

<MemoryPanel bind:open={memoryPanelOpen} />

<style>
	.chat-pane {
		width: 100%;
		transition: width 0.2s ease;
	}
	@media (min-width: 1024px) {
		.chat-pane {
			width: var(--chat-width, 100%);
		}
	}
</style>
