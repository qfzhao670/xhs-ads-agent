/// <reference types="vite/client" />

interface Window {
  workshop: {
    showWindow(): void
    chooseProjectFolder(): Promise<ApiResult>
    initializeProject(folder: string): Promise<ApiResult>
    openRecentProject(folder: string): Promise<ApiResult>
    getRecentProjects(): Promise<string[]>
    importMaterial(): Promise<ApiResult>
    selectMaterialFiles(): Promise<MaterialFileSelectionResult>
    getPathForFile(file: File): string
    listVideoProjects(): Promise<VideoResult>
    createVideoProject(): Promise<VideoResult>
    getVideoProject(id: string): Promise<VideoResult>
    selectVideoFiles(id: string): Promise<VideoResult>
    chooseVideoFiles(): Promise<VideoResult>
    previewVideoFiles(paths: string[]): Promise<VideoResult>
    importVideoFiles(id: string, paths: string[]): Promise<VideoResult>
    listVideoMaterials(): Promise<VideoResult>
    getVideoMaterialDetail(hash: string, offset?: number): Promise<VideoResult>
    deleteVideoMaterial(hash: string): Promise<VideoResult>
    deleteVideoProject(id: string): Promise<VideoResult>
    deleteVideoSource(id: string, sourceId: string): Promise<VideoResult>
    addVideoMaterials(id: string, hashes: string[]): Promise<VideoResult>
    selectVideoMusic(id: string, options?: { replaceId?: string; path?: string }): Promise<VideoResult>
    saveVideoProject(id: string, changes: Partial<VideoProject>): Promise<VideoResult>
    generateVideo(id: string): Promise<VideoResult>
    renderVideo(id: string, overlays: Array<{ id: string; dataUrl: string }>): Promise<VideoResult>
    polishVideo(id: string, overlays: Array<{ id: string; dataUrl: string }>): Promise<VideoResult>
    restoreVideoOriginal(id: string): Promise<VideoResult>
    exportVideo(id: string): Promise<VideoResult>
    onVideoProgress(callback: (payload: VideoProgress) => void): () => void
    extractMaterial(filePaths: string[]): Promise<ApiResult>
    exportMaterial(): Promise<ApiResult>
    getProject(): Promise<ApiResult>
    saveAsset(kind: AssetKind, value: Record<string, string>): Promise<ApiResult>
    deleteAsset(kind: AssetKind, id: string): Promise<ApiResult>
    toggleAsset(kind: AssetKind, id: string, enabled: boolean): Promise<ApiResult>
    downloadAssetTemplate(kind: BatchAssetKind): Promise<ApiResult>
    importAssetBatch(kind: BatchAssetKind): Promise<ApiResult>
    exportAsset(kind: AssetKind): Promise<ApiResult>
    uploadImageReferences(isCover: boolean): Promise<ApiResult>
    importImageReferencePackage(): Promise<ApiResult>
    exportImageReferencePackage(): Promise<ApiResult>
    retagImageReference(id: string): Promise<ApiResult>
    setImageReferenceRole(id: string, isCover: boolean): Promise<ApiResult>
    toggleImageReference(id: string, enabled: boolean): Promise<ApiResult>
    deleteImageReference(id: string): Promise<ApiResult>
    uploadRealPhotos(): Promise<ApiResult>
    importRealPhotoPackage(): Promise<ApiResult>
    exportRealPhotoPackage(): Promise<ApiResult>
    retagRealPhoto(id: string): Promise<ApiResult>
    toggleRealPhoto(id: string, enabled: boolean): Promise<ApiResult>
    deleteRealPhoto(id: string): Promise<ApiResult>
    getSettings(): Promise<ModelSettings>
    readClipboardText(): Promise<string>
    saveSettings(settings: ModelSettings): Promise<ApiResult>
    extractFacts(resolution: string | undefined, thinking: boolean): Promise<ApiResult>
    configureGeneration(mode: ContentMode, userBriefRaw: string): Promise<ApiResult>
    generateStrategies(thinking: boolean): Promise<ApiResult>
    selectStrategy(ids: string[], strategyAdvice: Record<string, string>): Promise<ApiResult>
    startNewGeneration(): Promise<ApiResult>
    deleteGeneration(id: string): Promise<ApiResult>
    generateDraft(thinking: boolean): Promise<ApiResult>
    reviseDraft(request: string, version: number, thinking: boolean): Promise<ApiResult>
    saveManualDraft(draft: { version: number; title: string; body: string; hashtags: string }): Promise<ApiResult>
    confirmDraft(version: number): Promise<ApiResult>
    archiveFinal(version: number, force?: boolean, generationId?: string): Promise<ApiResult>
    removeFinalContent(id: string): Promise<ApiResult>
    createImageSet(version: number, generationId?: string): Promise<ApiResult>
    createRealPosterPlan(version: number, generationId?: string): Promise<ApiResult>
    saveRealPosterPage(taskId: string, pageId: string, dataUrl: string, pageUpdate?: RealPosterPageUpdate): Promise<ApiResult>
    generateRealPosterDecoration(taskId: string, pageId: string, baseDataUrl: string): Promise<ApiResult>
    selectRealPosterVariant(taskId: string, pageId: string, imageId: string): Promise<ApiResult>
    regenerateImagePage(taskId: string, pageId: string, feedback: string): Promise<ApiResult>
    readGeneratedImage(relativePath: string): Promise<ApiResult>
    exportGeneratedImage(taskId: string, imageId: string): Promise<ApiResult>
    exportImageSet(taskId: string): Promise<ApiResult>
    onImageProgress(callback: (payload: ImageProgressEvent) => void): () => void
    onImageReferenceProgress(callback: (payload: ImageReferenceProgressEvent) => void): () => void
    onRealPhotoProgress(callback: (payload: RealPhotoProgressEvent) => void): () => void
    onModelStream(callback: (payload: ModelStreamEvent) => void): () => void
  }
}

type AssetKind = 'keywords' | 'references' | 'rules'
type VideoSource = { id: string; hash?: string; path: string; name: string; duration: number; width: number; height: number; hasAudio: boolean; enabled: boolean; mustInclude?: boolean; summary: string; thumb: string; cached?: boolean; frameInsights?: VideoFrameInsight[]; frames: Array<{ at: number; file: string }> }
type VideoTransition = 'none' | 'fade' | 'wipeleft' | 'slideup' | 'wiperight' | 'circleopen'
type VideoShot = { id: string; sourceId: string; start: number; end: number; cropX?: number; cropY?: number; sourceVolume?: number; sourceMuted?: boolean; transition?: VideoTransition; caption: string; role: string; reason: string; locked: boolean }
type VideoTitleStyle = 'kinetic' | 'pop' | 'ink' | 'neon' | 'cinema'
type VideoVisualOverlay = { lines?: string[]; variant?: 'label' | 'outro'; id: string; type: 'text' | 'title'; text: string; start: number; end: number; subtitle?: string; style?: VideoTitleStyle; position?: 'top' | 'center' | 'bottom'; accent?: string }
type VideoAudioClip = { sourceDuration?: number; fadeIn?: number; fadeOut?: number; loop?: boolean; ducking?: boolean; duckVolume?: number; id: string; path: string; name: string; start: number; trimStart: number; duration: number; volume: number }
type VideoFrameInsight = { at: number; scene: string; action: string; quality: string; recommendation: string; scope?: 'frame' | 'segment' }
type VideoCachedFrame = { at: number; thumbnail: string; insight: VideoFrameInsight | null }
type VideoMaterial = { hash: string; name: string; duration: number; width: number; height: number; hasAudio: boolean; summary: string; thumb: string; frameCount: number; updatedAt: string }
type VideoPolish = { look?: { version?: number; theme?: string; palette: string }; title: { id?: string; title: string; subtitle: string; style: VideoTitleStyle; duration: number; enabled: boolean; position: string }; notes: string[]; createdAt: string; originalDuration: number }
type VideoProject = { editProtected?: boolean; polish?: VideoPolish; id: string; name: string; brief: string; aspect: '16:9' | '9:16'; audioMode?: 'mute' | 'keep'; motionTransitions?: boolean; sources: VideoSource[]; shots: VideoShot[]; visualOverlays: VideoVisualOverlay[]; audioClips: VideoAudioClip[]; durationReason?: string; status: string; updatedAt: string; previewVersion: number; version: number }
type VideoResult = { ok: boolean; error?: string; project?: VideoProject; projects?: Array<{ id: string; name: string; updatedAt: string; duration: number }>; materials?: VideoMaterial[]; material?: VideoMaterial; frames?: VideoCachedFrame[]; nextOffset?: number; deletedId?: string; deletedHash?: string; detachedProjects?: number; errors?: string[]; reused?: number; savedPath?: string; files?: Array<{ path: string; name: string; size: number; duration?: number; width?: number; height?: number; thumb?: string; cacheHit?: boolean; error?: string; loading?: boolean }> }
type VideoProgressShot = { id: string; sourceName: string; thumbnail: string; start: number; end: number; role: string; reason: string }
type VideoProgress = { polishStage?: number; polishTaskCurrent?: number; polishTaskTotal?: number; phase: string; kind?: string; current: number; total: number; label: string; sourceId?: string; sourceName?: string; sourceHash?: string; sourceIndex?: number; sourceTotal?: number; sourceDuration?: number; thumbnail?: string; insight?: string; frameCount?: number; frameIndex?: number; frameAt?: number; frameInsight?: VideoFrameInsight; shotIndex?: number; shotTotal?: number; shot?: VideoProgressShot; shotDraft?: { sourceId: string; start: number; end: number; role: string; reason: string }; reused?: boolean }
type BatchAssetKind = AssetKind
type ApiResult = { ok: boolean; data?: ProjectData; error?: string; folder?: string; initialized?: boolean; imported?: number; exported?: number; skipped?: number; failed?: number; savedPath?: string; imageUrl?: string; duplicateId?: string; archivedId?: string; taskId?: string; pageId?: string }
type MaterialUploadFile = { name: string; path: string; size: number }
type MaterialFileSelectionResult = { ok: boolean; error?: string; files?: MaterialUploadFile[] }
type ImageModelSettings = {
  enabled: boolean; protocol: 'dashscope' | 'openai'; baseUrl: string; apiKey: string; model: string; size: string; count: number;
  promptExtendMode: 'agent' | 'direct'; enableThinking: boolean; watermark: boolean
}
type ModelSettings = { baseUrl: string; apiKey: string; model: string; visionModel: string; image: ImageModelSettings }
type ModelStreamEvent = { operation: string; kind?: 'content' | 'thinking'; chunk: string; reset?: boolean; done?: boolean }
type ImageProgressEvent = {
  version: number; pageId?: string; phase: 'planning' | 'rewriting' | 'generating' | 'page-done' | 'done';
  current: number; total: number; label: string; task?: ImageTask
}
type ImageReferenceProgressEvent = {
  phase: 'added' | 'tagging' | 'item-done' | 'done'; current: number; total: number; label: string;
  references?: ImageReference[]; reference?: ImageReference
}
type RealPhotoProgressEvent = {
  phase: 'added' | 'analyzing' | 'item-done' | 'done'; current: number; total: number; label: string;
  photos?: RealPhoto[]; photo?: RealPhoto
}

type Keyword = {
  id: string; category: string; root: string; partOfSpeech: string; intentTag: string;
  suggestedUse: string; enabled: boolean; createdAt: string; updatedAt: string
}
type Rule = {
  id: string; prohibited: string; riskType: string; basis: string; handling: string;
  replacement: string; enabled: boolean; createdAt: string; updatedAt: string
}
type Reference = {
  id: string; title: string; body: string; hashtags: string[]; enabled: boolean; createdAt: string; updatedAt: string
}
type ImageReferenceTags = {
  summary: string; visualMedium: 'photo' | 'mixed' | 'graphic'; sceneType: string; photographicElements: string[];
  useCases: string[]; visualStyle: string; composition: string; textLayout: string;
  colorPalette: string[]; keyElements: string[]; keywords: string[]; avoidCopying: string[]
}
type ImageReference = {
  id: string; originalName: string; relativePath: string; width: number; height: number; isCover: boolean;
  enabled: boolean; taggingStatus: 'pending' | 'ready' | 'failed'; taggingError: string; tags: ImageReferenceTags;
  createdAt: string; updatedAt: string
}
type RealPhotoVisualTags = {
  orientation: 'landscape' | 'portrait' | 'square'; shotScale: string; subjectPosition: string;
  dominantColors: string[]; quality: 'high' | 'medium' | 'low'; textSafeArea: 'top' | 'bottom' | 'left' | 'right' | 'none'
}
type RealPhotoTags = {
  originalDescription: string; visibleText: string[]; businessContext: string; businessRelation?: string; themeTags: string[]; sceneTags: string[];
  subjectTags: string[]; actionTags: string[]; visualTags: RealPhotoVisualTags
}
type RealPhoto = {
  id: string; originalName: string; relativePath: string; width: number; height: number; hash: string; enabled: boolean;
  taggingStatus: 'pending' | 'ready' | 'failed'; taggingError: string; tags: RealPhotoTags; createdAt: string; updatedAt: string
}
type Conflict = { topic: string; versions: string[]; question: string }
type Facts = { confirmedFacts: { category: string; items: string[] }[]; promotionalExpressions: string[]; conflicts: Conflict[]; generatedAt: string }
type ContentMode = 'explicit' | 'native'
type GenerationConfig = { mode: ContentMode | ''; userBriefRaw: string; updatedAt: string }
type StrategySnapshot = { targetAudience?: string; triggerMoment?: string; coreQuestion?: string; readerValue?: string; businessBridge?: string; route?: string; [key: string]: unknown }
type Strategy = {
  id: string; mode?: ContentMode; name: string; angle: string; targetAudience?: string; triggerMoment?: string; coreQuestion?: string;
  readerValue?: string; businessBridge?: string; materialPoints: string[]; creativeContexts?: string[]; searchPhrases?: string[];
  route: string; productExposure?: 'light' | 'clear'; referenceIds: string[]; differenceFromArchive?: string; mustNotInclude?: string[]; bestFor: string
}
type Draft = {
  version: number; title: string; body: string; hashtags: string[]; strategyId: string; referenceIds: string[]; revisionRequest: string;
  strategySnapshot?: StrategySnapshot; instructionReport?: { followed?: string[]; overrodeStrategy?: boolean; notFollowed?: { instruction: string; reason: string }[] };
  createdAt: string; confirmed: boolean
}
type FinalContent = {
  id: string; mode: ContentMode; status: 'archived' | 'removed'; generationId: string; draftVersion: number; strategyId: string;
  title: string; body: string; hashtags: string[]; strategySnapshot: StrategySnapshot; userInstructionsRaw: string[]; factIds: string[];
  referenceIds: string[]; imageTaskId: string; imagePaths: string[]; textHash: string; duplicateOverride: boolean;
  archivedAt: string; removedAt: string | null
}
type ImageBrief = {
  purpose: string; coverTitle: string; subtitle: string; style: 'lifestyle' | 'event' | 'product' | 'guide' | 'editorial';
  visualMode: 'photoreal' | 'mixed' | 'graphic';
  subject: string; scene: string; composition: string; palette: string[]; mood: string;
  mustShow: string[]; mustAvoid: string[]; extraNotes: string;
  pageRole: 'cover' | 'content' | 'summary'; pageLabel: string; visualContinuity: string
}
type GeneratedImage = {
  id: string; relativePath: string; createdAt: string; model: string; size: string; seed: number;
  requestId: string; prompt: string; negativePrompt: string; pageId: string; revision: number; feedback: string; referenceImageIds: string[];
  sourcePhotoIds?: string[]; renderType?: 'real_photo_poster' | 'real_photo_ai_decorated'
}
type ImagePlanPage = {
  id: string; role: 'cover' | 'content' | 'summary'; label: string; purpose: string; title: string; referenceImageIds: string[]; brief: ImageBrief;
  promotionTheme?: string; subtitle?: string; sourcePhotoIds?: string[]; groupReason?: string; evidenceQuotes?: string[];
  photoMatches?: RealPhotoMatch[]; relevanceLevel?: RealPhotoMatchLevel; relevanceReason?: string; needsReview?: boolean;
  layoutTemplateId?: string; textPosition?: 'top' | 'bottom'; accentColor?: string
}
type RealPhotoMatchLevel = 'direct' | 'supporting' | 'contextual' | 'fallback' | 'conflicting'
type RealPhotoMatch = { photoId: string; relevanceLevel: RealPhotoMatchLevel; evidenceQuotes: string[]; reason: string }
type RealPosterPageUpdate = Pick<ImagePlanPage, 'id' | 'title' | 'subtitle' | 'sourcePhotoIds' | 'layoutTemplateId' | 'textPosition' | 'accentColor'> & { createNew?: boolean }
type ImagePlan = { version: number; concept: string; visualContinuity: string; pages: ImagePlanPage[] }
type ImageTask = {
  id: string; mode?: 'ai_generated' | 'real_photo_poster'; generationId: string; strategyId: string; draftVersion: number; brief: ImageBrief | null;
  prompt: string; negativePrompt: string; artifactDir: string; images: GeneratedImage[];
  selectedImageId: string; currentImageIds: Record<string, string>; plan: ImagePlan; createdAt: string; updatedAt: string
}
type GenerationRecord = {
  id: string; createdAt: string; archivedAt: string; strategies: Strategy[];
  selectedStrategyIds?: string[]; selectedStrategyId: string; strategyAdvice?: Record<string, string>; advice: string; drafts: Draft[];
  material?: ProjectData['material']; keywords?: Keyword[]; references?: Reference[]; rules?: Rule[]; facts?: Facts | null
  imageTasks?: ImageTask[]; generationConfig?: GenerationConfig
}
type ProjectData = {
  meta: { name: string; root: string; createdAt: string; updatedAt: string }
  material: { exists: boolean; name: string; content: string }
  keywords: Keyword[]; references: Reference[]; rules: Rule[]; imageReferences: ImageReference[]; realPhotos: RealPhoto[]; finalContents: FinalContent[]
  generationConfig: GenerationConfig
  facts: Facts | null; strategies: Strategy[]; selectedStrategyIds: string[]; selectedStrategyId: string; strategyAdvice: Record<string, string>; advice: string
  drafts: Draft[]; currentDraft: Draft | null; imageTasks: ImageTask[]
  currentGeneration: { id: string; createdAt: string }
  generationHistory: GenerationRecord[]
}
