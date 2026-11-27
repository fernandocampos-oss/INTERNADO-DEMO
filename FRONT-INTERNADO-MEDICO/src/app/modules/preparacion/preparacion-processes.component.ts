import { Component, OnInit, OnDestroy, Optional, NgZone, ViewChild, ElementRef } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import {
    preparationError,
    extractValidationErrors,
    PreparacionSessionService,
    PrepProcess,
    PrepProcessDetail,
    PrepProcessCategory,
    PrepProcessUniversity,
    PrepProcessContent,
    PrepResponsibleDesignation,
    PrepUniversityUser,
    PrepUniversityCompliance,
    PrepCategory,
    PrepUniversity,
    PrepContent,
    PrepVersionSummary,
    PrepUploadBatch,
    PrepUploadValidationError,
    PrepCorrectionRequest,
    PrepDashboardSummary,
    PrepDashboardCategory,
    PrepDashboardUniversity,
    PrepDashboardMatrix,
    PrepDashboardMatrixCell,
    PrepDashboardActivity,
    PrepUniversityMyProgress,
    PrepBankQuestion,
    PrepBankResumen,
    PrepBankPagination,
    ProcessExpertDto,
    AvailableExpertDto,
    ProcessSelectionConfigDto,
    ExpertMyAssignmentsDto,
    ExpertMyAssignmentCategoryDto,
    SelectionCategoryConfigDto,
    ProcessExpertCategoryDto,
    SelectionProgressDto,
    MySelectionDto,
    MySelectedQuestionItemDto,
    ProcessQuestionSelectionDto,
    PrepReadinessCheck,
    PrepProcessReadiness,
    PrepSelectionReadiness,
    AvailableDeclarationVersion,
    PrepReviewCategorySummary,
    PrepReviewSummary,
    PrepReviewQuestionItem,
    PrepReviewAlternative,
    PrepReviewObservation,
    PrepReviewQuestionDetail,
    PrepReplacementCandidate,
    PrepReviewReadiness,
    PrepReviewQuestionsQuery,
    PrepGenerationCategorySummary,
    PrepExamGenerationSummary,
    PrepTraceabilityItem,
    PrepQuestionLineage,
    PrepTraceabilityQuery,
    PrepModeBReadiness,
    PrepProtectedAnswerReveal
} from './preparacion-session.service';

const processStyles = '';

export { toDatetimeLocal, fromDatetimeLocal, getProcessStateHumanLabel, getProcessOperationalHumanLabel } from './utils/process-helpers';
import { toDatetimeLocal, fromDatetimeLocal, getProcessStateHumanLabel, getProcessOperationalHumanLabel } from './utils/process-helpers';

export { PreparacionProcessesComponent } from './components/process-list.component';

@Component({
    selector: 'prep-process',
    templateUrl: './preparacion-process.component.html',
    styles: [processStyles]
})

export class PreparacionProcessComponent implements OnInit, OnDestroy {
    getAlternativeLetter(i: number): string {
        const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
        return letters[i] || String(i + 1);
    }
    creating = false;
    initialDetailLoading = true;
    initialDetailSpinnerVisible = false;
    private initialDetailTimer?: ReturnType<typeof setTimeout>;

    private finishInitialDetailLoad(): void {
        if (this.initialDetailTimer !== undefined) {
            clearTimeout(this.initialDetailTimer);
            this.initialDetailTimer = undefined;
        }
        this.initialDetailSpinnerVisible = false;
        this.initialDetailLoading = false;
    }
    busy = false;
    error = '';
    notice = '';
    process?: PrepProcessDetail;

    // Form fields
    nombre = '';
    anio = new Date().getFullYear();
    totalPreguntas: number | null = null;
    numeroAlternativas: number | null = null;
    modo: 'A' | 'B' = 'A';
    zonaHoraria = 'America/Lima';
    recepcionInicio = '';
    recepcionFin = '';

    // Collections
    processCategories: PrepProcessCategory[] = [];
    processUniversities: PrepProcessUniversity[] = [];
    bankUniversities: PrepProcessUniversity[] = [];
    masterCategories: PrepCategory[] = [];
    masterUniversities: PrepUniversity[] = [];
    availableVersions: PrepVersionSummary[] = [];
    availableDeclarationVersions: AvailableDeclarationVersion[] = [];
    boundDeclaration: PrepProcessContent | null = null;
    boundDeclarationError: string | null = null;
    availableDeclarationsError: string | null = null;

    // Human Workflow / Wizard (Admin BORRADOR)
    private _adminDraftStep = 1;
    get adminDraftStep(): number {
        return this._adminDraftStep;
    }
    set adminDraftStep(val: number) {
        this._adminDraftStep = val;
        if (val === 5 && !this.boundDeclaration && this.process) {
            void this.loadBoundDeclaration();
        }
    }
    processReadiness: PrepProcessReadiness | null = null;
    processReadinessLoading = false;
    processReadinessError: string | null = null;

    // Selection Readiness (Admin RECEPCION_PREGUNTAS -> SELECCION_EXPERTOS)
    selectionReadiness: PrepSelectionReadiness | null = null;
    selectionReadinessLoading = false;
    selectionReadinessError: string | null = null;

    // Selections for admin adding
    selectedCategoryToAdd = '';
    selectedUniversityToAdd = '';
    selectedVersionIdToBind = '';
    transitionMotivo = '';
    overrideEtapa: 'RECEPCION' | 'SELECCION' = 'RECEPCION';
    overrideAccion: 'ABRIR' | 'CERRAR' = 'ABRIR';
    overrideMotivo = '';
    selectedUniForCompliance = '';
    adminCompliance: PrepUniversityCompliance | null = null;

    // University flow fields
    responsible: PrepResponsibleDesignation | null = null;
    universityMembers: PrepUniversityUser[] = [];
    compliance: PrepUniversityCompliance | null = null;
    selectedUserId = '';
    respCargo = '';
    respTelefono = '';
    respCorreo = '';
    respCargoTouched = false;
    respTelefonoTouched = false;
    respCorreoTouched = false;
    showDesignationConfirmModal = false;
    pendingDesignationMember: PrepUniversityUser | null = null;

    get isRespCargoValid(): boolean {
        const val = (this.respCargo || '').trim();
        if (val.length < 3 || val.length > 100) return false;
        if (!/[a-zA-ZáéíóúÁÉÍÓÚñÑ]/.test(val)) return false;
        if (!/[^0-9\s!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(val)) return false;
        return true;
    }

    get isRespTelefonoValid(): boolean {
        const val = (this.respTelefono || '').trim();
        if (val.length < 6 || val.length > 20) return false;
        if (!/^[\d\s+\-()]+$/.test(val)) return false;
        const digitsOnly = val.replace(/\D/g, '');
        return digitsOnly.length >= 6;
    }

    get isRespCorreoValid(): boolean {
        const val = (this.respCorreo || '').trim();
        if (!val || val.length > 255) return false;
        return /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(val);
    }

    get isDesignationFormValid(): boolean {
        return !!this.selectedUserId && this.isRespCargoValid && this.isRespTelefonoValid && this.isRespCorreoValid;
    }

    markDesignationFormTouched(): void {
        this.respCargoTouched = true;
        this.respTelefonoTouched = true;
        this.respCorreoTouched = true;
    }

    sanitizeTelefono(val: string | null | undefined): string {
        if (!val) return '';
        return val.replace(/[^\d\s+\-()]/g, '').slice(0, 20);
    }

    onTelefonoInput(event: Event): void {
        const input = event.target as HTMLInputElement;
        if (!input) return;
        const sanitized = this.sanitizeTelefono(input.value);
        this.respTelefono = sanitized;
        if (input.value !== sanitized) {
            input.value = sanitized;
        }
    }

    onTelefonoKeyDown(event: KeyboardEvent): void {
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        const allowedSpecialKeys = ['Backspace', 'Tab', 'Enter', 'Escape', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Delete', 'Home', 'End'];
        if (allowedSpecialKeys.includes(event.key)) return;
        if (!/^[\d\s+\-()]$/.test(event.key)) {
            event.preventDefault();
        }
    }
    aceptoDeclaration = false;
    myUniversityId: string | null = null;
    showRotationForm = false;
    complianceError: string | null = null;
    uploadsError: string | null = null;
    correctionsError: string | null = null;
    progressError: string | null = null;

    // Progressive disclosure state for university view
    universityStep: 1 | 2 | 3 | 4 = 1;
    userChangedUniversityStep = false;
    showResponsibleDetail = false;
    showDeclarationDetail = false;
    showDesignationsHistory = false;
    showUploadsHistory = false;
    showPreconditions = false;
    showProgressDetail = false;
    selectedCategoryCode = '';

    // Expert flow confirmation modal
    showConfirmModal = false;
    pendingConfirmQuestionId: string | null = null;
    pendingConfirmQuestionCode = '';

    // Phase 4C: Question uploads & corrections
    uploads: PrepUploadBatch[] = [];
    currentLote: PrepUploadBatch | null = null;
    activeCorrection: PrepCorrectionRequest | null = null;
    correctionHistory: PrepCorrectionRequest[] = [];
    validationErrors: PrepUploadValidationError[] = [];
    selectedFile: File | null = null;
    showCorrectionForm = false;
    motivoCorreccion = '';
    adminCorrections: PrepCorrectionRequest[] = [];
    resolvingCorrection: PrepCorrectionRequest | null = null;
    resolutionDecision: 'APROBAR' | 'RECHAZAR' = 'APROBAR';
    resolutionMotivo = '';
    showResolutionModal = false;

    // Per-category uploads & corrections state
    categorySelectedFiles: { [catId: string]: File } = {};
    categoryUploading: { [catId: string]: boolean } = {};
    categoryCorrectionModals: { [catId: string]: boolean } = {};
    categoryDeclareEmptyModals: { [catId: string]: boolean } = {};
    categoryDeclaringEmpty: { [catId: string]: boolean } = {};
    advancingToGeneral = false;
    categoryMotivoCorreccion: { [catId: string]: string } = {};
    categoryValidationErrors: { [catId: string]: PrepUploadValidationError[] } = {};
    categoryUploadError: { [catId: string]: string } = {};

    // Phase 5A: Dashboard & Monitoring
    pollingActive = true;
    private pollingTimer: any = null;
    private consecutiveErrors = 0;
    activeDashboardTab: 'resumen' | 'categorias' | 'matriz' | 'universidades' | 'actividad' = 'resumen';
    dashboardSummary: PrepDashboardSummary | null = null;
    dashboardCategories: PrepDashboardCategory[] = [];
    dashboardUniversities: PrepDashboardUniversity[] = [];
    dashboardMatrix: PrepDashboardMatrix | null = null;
    dashboardActivity: PrepDashboardActivity[] = [];
    myProgress: PrepUniversityMyProgress | null = null;
    private matrixCellMap = new Map<string, PrepDashboardMatrixCell>();

    // Phase 5B: Question Bank
    bankQuestions: PrepBankQuestion[] = [];
    bankResumen: PrepBankResumen | null = null;
    bankPagination: PrepBankPagination | null = null;
    bankLimit = 20;
    bankOffset = 0;
    bankCategoryFilter = '';
    bankUniversityFilter = '';
    bankLoading = false;
    selectedBankQuestion: PrepBankQuestion | null = null;
    questionDetailLoading = false;
    questionDetailError = false;
    private questionDetailRequest = 0;
    showQuestionModal = false;
    selectedReservedQuestion: PrepBankQuestion | null = null;
    reservedDetailLoading = false;
    reservedDetailError = false;
    private reservedDetailRequest = 0;
    showReservedDetail = false;
    selectedConfirmedQuestion: PrepBankQuestion | null = null;
    confirmedDetailLoading = false;
    confirmedDetailError = false;
    private confirmedDetailRequest = 0;
    showConfirmedDetail = false;

    // Phase 6A: Selection Config & Expert Assignment
    selectionConfig: ProcessSelectionConfigDto | null = null;
    assignedExperts: ProcessExpertDto[] = [];
    get activeExpertCount(): number { return this.assignedExperts.filter(expert => expert.habilitado).length; }
    availableExperts: AvailableExpertDto[] = [];
    availableExpertsError = '';
    assignedExpertsError = '';
    myExpertAssignments: ExpertMyAssignmentsDto | null = null;
    selectedExpertUserId = '';
    editingExpertCategories: ProcessExpertDto | null = null;
    selectedProcessCategoryIdsForExpert: { [id: string]: boolean } = {};
    showCategoryEditorModal = false;
    replacingExpert: ProcessExpertDto | null = null;
    replacementUserId = '';
    replacementError = '';

    get expertReplacementCandidates(): AvailableExpertDto[] {
        return this.availableExperts.filter(expert => expert.id !== this.replacingExpert?.usuarioId && !expert.alreadyAssigned);
    }

    // Phase 6B: Selection State & My Selection
    selectionProgress: SelectionProgressDto | null = null;
    mySelection: MySelectionDto | null = null;
    bankSelectionStateFilter: '' | 'AVAILABLE' | 'RESERVED' | 'CONFIRMED' = '';
    selectionActionPending = false;

    // Phase 7: Review, Observation & Substitution
    reviewSummary: PrepReviewSummary | null = null;
    reviewSummaryLoading = false;
    reviewQuestions: PrepReviewQuestionItem[] = [];
    reviewQuestionsLoading = false;
    reviewQuestionsError = '';
    reviewCategoryFilter = '';
    reviewObservationFilter = '';
    reviewOnlyReplacements = false;
    reviewReadiness: PrepReviewReadiness | null = null;
    reviewReadinessLoading = false;

    get filteredReviewQuestions(): PrepReviewQuestionItem[] {
        let list = this.reviewQuestions || [];
        if (this.reviewObservationFilter === 'ABIERTAS') {
            list = list.filter(q => q.observacionesAbiertas > 0 || q.tieneObservacionesAbiertas);
        } else if (this.reviewObservationFilter === 'SIN_OBSERVACIONES') {
            list = list.filter(q => q.totalObservaciones === 0);
        }
        if (this.reviewOnlyReplacements) {
            list = list.filter(q => q.esReemplazo);
        }
        return list;
    }

    getQuestionReviewStatus(q: PrepReviewQuestionItem): { label: string; badgeClass: string } {
        if (q.observacionesAbiertas > 0 || q.tieneObservacionesAbiertas) {
            return { label: 'Con observaciones abiertas', badgeClass: 'badge-danger' };
        }
        if (q.totalObservaciones === 0) {
            return { label: 'Sin observaciones', badgeClass: 'badge-draft' };
        }
        return { label: 'Sin observaciones abiertas', badgeClass: 'badge-success' };
    }

    // Review Question Detail Modal
    showReviewQuestionModal = false;
    selectedReviewQuestion: PrepReviewQuestionItem | null = null;
    selectedReviewQuestionDetail: PrepReviewQuestionDetail | null = null;
    reviewQuestionDetailLoading = false;
    reviewQuestionDetailError = '';
    newObservationMotivo = '';
    creatingObservation = false;

    // Review Observation Resolution Mini-Modal / inline state
    resolvingObservationId: string | null = null;
    observationResolutionType: 'SUBSANADA' | 'RECHAZADA' | null = null;
    observationResolutionMotivo = '';
    resolvingObservation = false;

    // Substitution Modal
    showSubstitutionModal = false;
    substitutionTargetQuestion: PrepReviewQuestionItem | null = null;
    substitutionLinkedObservation: PrepReviewObservation | null = null;
    replacementCandidates: PrepReplacementCandidate[] = [];
    replacementCandidatesLoading = false;
    substitutionError = '';
    selectedReplacementQuestionId = '';
    substitutionMotivo = '';
    substitutingQuestion = false;

    // Phase 8: Formal Closure, Exam Generation & Traceability
    closingProcess = false;
    generatingExam = false;
    generationSummary: PrepExamGenerationSummary | null = null;
    generationSummaryLoading = false;
    traceabilityItems: PrepTraceabilityItem[] = [];
    traceabilityTotal = 0;
    traceabilityLoading = false;
    traceabilityLimit = 50;
    traceabilityOffset = 0;
    traceabilityCatFilter = '';
    traceabilityUniFilter = '';
    traceabilitySearch = '';
    selectedQuestionLineage: PrepQuestionLineage | null = null;
    lineageModalOpen = false;
    lineageLoading = false;
    lineageError = '';
    lineageNumber: number | null = null;
    private lineageRequest = 0;
    private lineagePreviousFocus: HTMLElement | null = null;
    private lineagePreviousOverflow: string | null = null;

    @ViewChild('lineageDialog') set lineageDialog(ref: ElementRef<HTMLElement> | undefined) {
        if (ref) ref.nativeElement.focus({ preventScroll: true });
    }

    onLineageKeydown(event: KeyboardEvent): void {
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            this.closeLineageModal();
        } else if (event.key === 'Tab') {
            const dialog = event.currentTarget as HTMLElement;
            const elements = Array.from(dialog.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled]), [tabindex="0"]'));
            const first = elements[0];
            const last = elements[elements.length - 1];
            if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog)) {
                event.preventDefault(); last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault(); first?.focus();
            }
        }
    }
    downloadingTraceabilityXlsx = false;

    // Phase 9: Mode B & Exam Documents
    downloadingDocument = false;
    downloadingWord = false;
    downloadingAnswerKey = false;
    modeBReadiness: PrepModeBReadiness | null = null;
    modeBLoading = false;
    revealedAnswer: PrepProtectedAnswerReveal | null = null;
    revealingAnswer = false;
    private activeSelectionOpToken = 0;
    activeToasts: Array<{ id: number; severity: string; summary: string; detail: string; life: number; timer?: any }> = [];
    private toastIdCounter = 0;

    constructor(
        public readonly session: PreparacionSessionService,
        private readonly route: ActivatedRoute,
        private readonly router: Router,
        @Optional() private readonly messageService?: MessageService,
        @Optional() private readonly ngZone?: NgZone
    ) {}

    private notify(severity: 'success' | 'info' | 'warn' | 'error', summary: string, detail: string, life = 3000): void {
        if (!this.messageService) {
            this.notice = detail;
            return;
        }

        const toastItem = {
            id: ++this.toastIdCounter,
            severity,
            summary,
            detail,
            life,
            timer: undefined as any
        };

        toastItem.timer = setTimeout(() => {
            this.removeActiveToast(toastItem.id);
        }, life);

        this.activeToasts.push(toastItem);

        if (this.activeToasts.length > 2) {
            const oldest = this.activeToasts.shift();
            if (oldest?.timer) {
                clearTimeout(oldest.timer);
            }
        }

        this.messageService.add({
            severity,
            summary,
            detail,
            life
        });
    }

    notifySuccess(summary: string, detail: string, life = 5000): void {
        this.notify('success', summary, detail, life);
    }

    notifyInfo(summary: string, detail: string, life = 3000): void {
        this.notify('info', summary, detail, life);
    }

    notifyWarn(summary: string, detail: string, life = 5000): void {
        this.notify('warn', summary, detail, life);
    }

    notifyError(summary: string, detail: string, life = 6000): void {
        this.notify('error', summary, detail, life);
    }

    private removeActiveToast(id: number): void {
        const idx = this.activeToasts.findIndex(t => t.id === id);
        if (idx !== -1) {
            const [item] = this.activeToasts.splice(idx, 1);
            if (item?.timer) {
                clearTimeout(item.timer);
            }
        }
    }

    private clearActiveToasts(): void {
        for (const item of this.activeToasts) {
            if (item.timer) {
                clearTimeout(item.timer);
            }
        }
        this.activeToasts = [];
    }

    isQuestionDetailOpen(q?: PrepBankQuestion | null): boolean {
        return Boolean(
            q &&
            this.showQuestionModal &&
            this.selectedBankQuestion?.id === q.id
        );
    }

    isReservedQuestionDetailOpen(item?: MySelectedQuestionItemDto | null): boolean {
        return Boolean(
            item &&
            this.showReservedDetail &&
            this.selectedReservedQuestion?.id === item.preguntaId
        );
    }

    isConfirmedQuestionDetailOpen(item?: MySelectedQuestionItemDto | null): boolean {
        return Boolean(
            item &&
            this.showConfirmedDetail &&
            this.selectedConfirmedQuestion?.id === item.preguntaId
        );
    }

    getBankTableColspan(): number {
        const hasStateCol = this.process?.estado === 'SELECCION_EXPERTOS' || this.process?.estado === 'REVISION_EXAMEN';
        if (this.isExpertUser) {
            return hasStateCol ? 4 : 3;
        }
        return hasStateCol ? 8 : 7;
    }

    trackByBankQuestion(_index: number, q: PrepBankQuestion): string {
        return q.id;
    }

    trackBySelectedQuestion(_index: number, item: MySelectedQuestionItemDto): string {
        return item.seleccionId || item.preguntaId;
    }

    trackByCategoryAssignment(_index: number, cat: ExpertMyAssignmentCategoryDto): string {
        return cat.procesoCategoriaId;
    }

    trackByBankCategory(_index: number, cat: { categoriaId: string }): string {
        return cat.categoriaId;
    }

    trackByBankUniversity(_index: number, u: PrepProcessUniversity): string {
        return u.universidadId;
    }

    private captureElementViewportTop(selector: string): number | null {
        if (typeof document === 'undefined') return null;
        try {
            const el = document.querySelector(selector);
            return el ? el.getBoundingClientRect().top : null;
        } catch {
            return null;
        }
    }

    private async waitForDomRender(): Promise<void> {
        return new Promise<void>(resolve => {
            if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
                let resolved = false;
                const timer = setTimeout(() => {
                    if (!resolved) {
                        resolved = true;
                        resolve();
                    }
                }, 50);
                window.requestAnimationFrame(() => {
                    window.requestAnimationFrame(() => {
                        if (!resolved) {
                            resolved = true;
                            clearTimeout(timer);
                            resolve();
                        }
                    });
                });
            } else {
                setTimeout(resolve, 0);
            }
        });
    }

    private async restoreElementViewportTop(
        selector: string,
        oldTop: number | null,
        fallbackSelector?: string,
        oldFallbackTop?: number | null
    ): Promise<void> {
        if (oldTop === null && (oldFallbackTop === null || oldFallbackTop === undefined)) return;

        await this.waitForDomRender();

        let el = selector ? document.querySelector(selector) : null;
        let baseTop = oldTop;
        if (!el && fallbackSelector && oldFallbackTop !== null && oldFallbackTop !== undefined) {
            el = document.querySelector(fallbackSelector);
            baseTop = oldFallbackTop;
        }
        if (!el || baseTop === null) return;

        const newTop = el.getBoundingClientRect().top;
        const delta = Math.round(newTop - baseTop);

        // Compensate layout shift smoothly; guard against unwanted abrupt upward jumps
        if (Math.abs(delta) > 1 && delta > -100 && typeof window.scrollBy === 'function') {
            window.scrollBy(0, delta);
        }
    }

    get isUniversityUser(): boolean {
        return this.session.profile.value?.rol === 'UNIVERSIDAD';
    }

    get isExpertUser(): boolean {
        return this.session.profile.value?.rol === 'EXPERTO';
    }

    get canExpertOperate(): boolean {
        return this.isExpertUser && this.process?.estado === 'SELECCION_EXPERTOS' && Boolean(this.process?.etapaAbierta);
    }

    get isUniversityComplete(): boolean {
        if (!this.myProgress || !this.myProgress.categorias || this.myProgress.categorias.length === 0) {
            return false;
        }
        return this.myProgress.categorias.every(c => Boolean(c.loteVigenteId) || (c.completo && c.recibido >= c.esperado));
    }

    get universityCategoryCards(): Array<{
        categoriaId: string;
        procesoCategoriaId: string;
        codigo: string;
        nombre: string;
        orden: number;
        esperado: number;
        recibido: number;
        faltante: number;
        completo: boolean;
        loteVigenteId?: string | null;
        estado?: string;
        estadoCorreccion?: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA' | 'CONSUMIDA' | null;
        solicitudId?: string | null;
        solicitudRowVersion?: string | null;
    }> {
        if (this.myProgress && this.myProgress.categorias && this.myProgress.categorias.length > 0) {
            return this.myProgress.categorias;
        }
        return this.processCategories.map((c, idx) => ({
            categoriaId: c.categoriaId,
            procesoCategoriaId: c.id,
            codigo: c.codigoSnapshot,
            nombre: c.nombreSnapshot,
            orden: c.orden || (idx + 1),
            esperado: Number(c.aportePorUniversidad) || 0,
            recibido: 0,
            faltante: Number(c.aportePorUniversidad) || 0,
            completo: false,
            loteVigenteId: null,
            estadoCorreccion: null,
        }));
    }

    getLoteVigenteForCategory(cat: { categoriaId?: string; procesoCategoriaId?: string; loteVigenteId?: string | null }): PrepUploadBatch | null {
        if (cat.loteVigenteId) {
            const found = this.uploads.find(u => u.loteId === cat.loteVigenteId);
            if (found) return found;
        }
        return this.uploads.find(u => u.esVigente && (u.categoriaId === cat.categoriaId || u.procesoCategoriaId === cat.procesoCategoriaId)) || null;
    }

    getActiveCorrectionForCategory(cat: { categoriaId?: string; procesoCategoriaId?: string; solicitudId?: string | null }): PrepCorrectionRequest | null {
        if (cat.solicitudId) {
            const found = this.correctionHistory.find(c => c.id === cat.solicitudId);
            if (found) return found;
        }
        return this.correctionHistory.find(c =>
            (c.categoriaId === cat.categoriaId || c.procesoCategoriaId === cat.procesoCategoriaId) &&
            ['PENDIENTE', 'APROBADA'].includes(c.estado)
        ) || this.correctionHistory.find(c =>
            (c.categoriaId === cat.categoriaId || c.procesoCategoriaId === cat.procesoCategoriaId)
        ) || null;
    }

    getProcessStateHumanLabel(state?: string): string {
        return getProcessStateHumanLabel(state);
    }

    getProcessOperationalHumanLabel(p?: PrepProcessDetail | PrepProcess | null): string {
        return getProcessOperationalHumanLabel(p);
    }

    get isRecepcionActive(): boolean {
        if (!this.process?.recepcionInicio || !this.process?.recepcionFin) return false;
        const now = Date.now();
        const start = new Date(this.process.recepcionInicio).getTime();
        const end = new Date(this.process.recepcionFin).getTime();
        return now >= start && now < end;
    }

    get isRecepcionPast(): boolean {
        if (!this.process?.recepcionFin) return false;
        return Date.now() >= new Date(this.process.recepcionFin).getTime();
    }

    scrollToStepSection(step: 1 | 2 | 3 | 4): void {
        if (typeof document === 'undefined') return;
        let targetId = 'responsibleSection';
        if (step === 1) {
            if (!this.responsible && this.canDesignateResponsible) {
                targetId = 'designation-form-section';
            } else if (this.responsible && this.showRotationForm) {
                targetId = 'rotation-form-section';
            } else {
                targetId = 'responsibleSection';
            }
        } else if (step === 2) {
            targetId = 'declarationSection';
        } else if (step === 3) {
            targetId = 'prepareFileSection';
        } else if (step === 4) {
            targetId = 'officialUploadSection';
        }

        const doScrollAndFocus = () => {
            const el = document.getElementById(targetId);
            if (el) {
                if (typeof el.scrollIntoView === 'function') {
                    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
                const focusTarget = (el.querySelector('h3, h4, input, select') as HTMLElement) || el;
                if (focusTarget && typeof focusTarget.focus === 'function') {
                    focusTarget.focus({ preventScroll: true });
                }
            }
        };

        doScrollAndFocus();
        setTimeout(doScrollAndFocus, 0);
    }

    setUniversityStep(step: 1 | 2 | 3 | 4, scroll = true): void {
        if (this.isUniversityUser && (step === 3 || step === 4) && !this.compliance?.declaracionAceptada) {
            this.universityStep = 2;
            this.notify('warn', 
                'Declaración Jurada requerida',
                'Debe aceptar formalmente la Declaración Jurada Institucional antes de acceder a la preparación de archivos o carga oficial.'
            );
            return;
        }
        this.universityStep = step;
        this.userChangedUniversityStep = true;
        if (step === 1 && !this.responsible && this.canDesignateResponsible) {
            void this.ensureUniversityMembersLoaded();
            this.preselectCandidateIfPossible();
        }
        if (scroll) {
            this.scrollToStepSection(step);
        }
    }

    get hasUploadedQuestions(): boolean {
        const hasBatches = Array.isArray(this.uploads) && this.uploads.length > 0;
        const hasReceivedQuestions = Boolean(this.myProgress?.categorias?.some(c => (c.recibido || 0) > 0 || Boolean(c.loteVigenteId)));
        return hasBatches || hasReceivedQuestions;
    }

    autoSelectUniversityStep(): void {
        if (this.userChangedUniversityStep) return;
        if (!this.responsible) {
            this.universityStep = 1;
        } else if (!this.compliance?.declaracionAceptada) {
            this.universityStep = 2;
        } else if (!this.hasUploadedQuestions) {
            this.universityStep = 3;
        } else {
            this.universityStep = 4;
        }
    }

    onContextualActionClick(step?: 1 | 2 | 3 | 4): void {
        if (!step) return;
        if (step === 1) {
            this.openDesignateResponsible();
        } else {
            this.setUniversityStep(step, true);
        }
    }

    openDesignateResponsible(): void {
        this.universityStep = 1;
        this.userChangedUniversityStep = true;
        if (this.responsible) {
            this.showRotationForm = true;
        }
        void this.ensureUniversityMembersLoaded();
        this.preselectCandidateIfPossible();
        this.scrollToStepSection(1);
    }

    async ensureUniversityMembersLoaded(): Promise<void> {
        if (!this.myUniversityId) {
            this.myUniversityId = await this.session.getMyUniversityId();
        }
        if (this.myUniversityId && !this.universityMembers.length) {
            try {
                const membersRes = await this.session.request<{ items: PrepUniversityUser[] }>(
                    'GET',
                    '/universities/' + encodeURIComponent(this.myUniversityId) + '/users'
                );
                this.universityMembers = (membersRes.items || []).filter(u => u.habilitado);
            } catch {
                this.universityMembers = [];
            }
        }
        this.preselectCandidateIfPossible();
    }

    preselectCandidateIfPossible(): void {
        if (this.selectedUserId) return;
        if (!this.universityMembers.length) return;
        const currentUserId = this.session.profile.value?.id;
        const self = this.universityMembers.find(u => u.id === currentUserId);
        if (self) {
            this.selectedUserId = self.id;
            this.onResponsibleUserChange(self.id);
        } else if (this.universityMembers.length === 1) {
            this.selectedUserId = this.universityMembers[0].id;
            this.onResponsibleUserChange(this.selectedUserId);
        }
    }

    onResponsibleUserChange(userId: string): void {
        this.respCargoTouched = false;
        this.respTelefonoTouched = false;
        this.respCorreoTouched = false;
        if (!userId) {
            this.respCargo = '';
            this.respTelefono = '';
            this.respCorreo = '';
            return;
        }
        const member = this.universityMembers.find(u => u.id === userId);
        if (member) {
            this.respCargo = member.cargo || '';
            this.respTelefono = this.sanitizeTelefono(member.telefono || '');
            this.respCorreo = member.correoInstitucional || '';
        } else {
            this.respCargo = '';
            this.respTelefono = '';
            this.respCorreo = '';
        }
    }

    selectCategory(code: string): void {
        this.selectedCategoryCode = code;
    }

    get selectedCategory(): any {
        const cards = this.universityCategoryCards;
        if (!cards || !cards.length) return null;
        if (this.selectedCategoryCode) {
            const found = cards.find(c => c.codigo === this.selectedCategoryCode);
            if (found) return found;
        }
        const incomplete = cards.find(c => !c.completo);
        return incomplete || cards[0];
    }

    get completedCategoriesCount(): number {
        return (this.myProgress?.categorias || this.universityCategoryCards || []).filter(c => c.completo).length;
    }

    get totalCategoriesCount(): number {
        return (this.myProgress?.categorias || this.universityCategoryCards || []).length;
    }

    get allPreconditionsMet(): boolean {
        return (
            this.process?.estado === 'RECEPCION_PREGUNTAS' &&
            Boolean(this.process?.etapaAbierta) &&
            Boolean(this.compliance?.declaracionAceptada) &&
            Boolean(this.responsible?.esTitularActual)
        );
    }

    get contextualUniversityAction(): {
        title: string;
        subtitle?: string;
        icon: string;
        severity: 'info' | 'warning' | 'success' | 'danger';
        actionStep?: 1 | 2 | 3 | 4;
        actionLabel?: string;
    } {
        if (!this.isUniversityUser) {
            return {
                title: 'Supervisión de Recepción',
                subtitle: 'Monitoreo del cumplimiento institucional de las universidades participantes.',
                icon: 'pi-eye',
                severity: 'info'
            };
        }
        if (this.process?.estado !== 'RECEPCION_PREGUNTAS') {
            return {
                title: `Etapa actual: ${this.getProcessStateHumanLabel(this.process?.estado)}`,
                subtitle: 'La recepción de preguntas solo está habilitada durante RECEPCION_PREGUNTAS.',
                icon: 'pi-clock',
                severity: 'warning'
            };
        }
        if (!this.process?.etapaAbierta) {
            return {
                title: 'Ventana operativa de recepción inactiva',
                subtitle: 'La recepción de preguntas se encuentra cerrada temporalmente por administración.',
                icon: 'pi-lock',
                severity: 'warning'
            };
        }
        if (!this.responsible) {
            return {
                title: 'Acción requerida: Designe al responsable oficial',
                subtitle: 'Designe al responsable oficial titular para habilitar la Declaración Jurada y las cargas.',
                icon: 'pi-user-plus',
                severity: 'warning',
                actionStep: 1,
                actionLabel: 'Designar responsable'
            };
        }
        if (!this.compliance?.declaracionAceptada) {
            if (this.responsible?.esTitularActual) {
                return {
                    title: 'Acción requerida: Acepte la Declaración Jurada',
                    subtitle: 'Acepte formalmente la Declaración Jurada Institucional para habilitar la carga de preguntas.',
                    icon: 'pi-file-edit',
                    severity: 'warning',
                    actionStep: 2,
                    actionLabel: 'Ir a Declaración Jurada'
                };
            }
            return {
                title: 'Pendiente: Firma de Declaración Jurada',
                subtitle: 'Solo el responsable titular activo puede firmar y aceptar la Declaración Jurada.',
                icon: 'pi-shield',
                severity: 'warning',
                actionStep: 2,
                actionLabel: 'Ver Declaración Jurada'
            };
        }
        if (!this.hasUploadedQuestions) {
            return {
                title: 'Paso siguiente: Prepare las preguntas en plantillas XLSX',
                subtitle: 'Descargue las plantillas oficiales XLSX por categoría antes de realizar la carga oficial.',
                icon: 'pi-file-excel',
                severity: 'info',
                actionStep: 3,
                actionLabel: 'Ir a preparar archivo'
            };
        }
        if (!this.isUniversityComplete) {
            const sel = this.selectedCategory;
            if (sel && !sel.completo) {
                return {
                    title: `Pendiente: Cargar ${sel.faltante || sel.esperado} preguntas en ${sel.nombre} (${sel.codigo})`,
                    subtitle: 'Descargue la plantilla, complete las preguntas requeridas y suba el archivo XLSX.',
                    icon: 'pi-upload',
                    severity: 'info',
                    actionStep: 4,
                    actionLabel: 'Cargar preguntas'
                };
            }
            return {
                title: 'Pendiente: Carga de preguntas incompleta',
                subtitle: 'Complete la carga oficial de todas las categorías requeridas.',
                icon: 'pi-upload',
                severity: 'info',
                actionStep: 4,
                actionLabel: 'Ver categorías'
            };
        }
        return {
            title: 'Todas las categorías tienen carga oficial vigente',
            subtitle: 'Su universidad ha completado satisfactoriamente la entrega de preguntas requeridas.',
            icon: 'pi-check-circle',
            severity: 'success'
        };
    }

    get hasExpertConfirmedAllQuestions(): boolean {
        if (!this.isExpertUser || !this.myExpertAssignments?.categorias?.length) {
            return false;
        }
        const fase = this.myExpertAssignments.faseActual || (this.myExpertAssignments.avanzadoGeneralesAt ? 'GENERAL' : 'ESPECIFICA');
        const activeCategories = this.myExpertAssignments.categorias.filter(c =>
            fase === 'GENERAL' ? Boolean(c.comun) : !c.comun
        );
        if (activeCategories.length === 0) {
            return false;
        }
        return activeCategories.every(cat => {
            if (cat.bloqueada) return false;
            const quota = Number(cat.cuotaIndividual != null ? cat.cuotaIndividual : cat.cuotaExamen) || 0;
            const confirmedCount = cat.misConfirmadas != null
                ? Number(cat.misConfirmadas)
                : (this.mySelection?.confirmadas?.filter(q => q.procesoCategoriaId === cat.procesoCategoriaId).length || 0);
            return confirmedCount >= quota;
        });
    }

    get canViewBank(): boolean {
        if (this.process?.estado === 'GENERADO' || this.process?.estado === 'CERRADO') {
            return false;
        }
        if (this.session.administrative) return true;
        if (this.isExpertUser) {
            if (this.process?.estado === 'BORRADOR' || this.process?.estado === 'RECEPCION_PREGUNTAS') {
                return false;
            }
            if (this.hasExpertConfirmedAllQuestions) {
                return false;
            }
            return true;
        }
        return false;
    }

    get bankSectionTitle(): string {
        if (this.isUniversityUser) return 'Banco de Preguntas Institucionales Vigentes';
        if (this.isExpertUser) return 'Banco de Preguntas';
        return 'Banco Unificado de Preguntas';
    }

    get hasExpertCategoryAssignments(): boolean {
        return (this.myExpertAssignments?.categorias?.length || 0) > 0;
    }

    get expertBankTotalVigente(): number {
        if (!this.isExpertUser || !this.myExpertAssignments?.categorias?.length) return 0;
        const fase = this.myExpertAssignments.faseActual || (this.myExpertAssignments.avanzadoGeneralesAt ? 'GENERAL' : 'ESPECIFICA');
        const filteredCats = this.myExpertAssignments.categorias.filter(c => fase === 'GENERAL' ? Boolean(c.comun) : !c.comun);
        const assignedIds = new Set(filteredCats.map(c => c.categoriaId));
        if (!this.bankResumen?.porCategoria?.length) return 0;
        return this.bankResumen.porCategoria
            .filter(c => assignedIds.has(c.categoriaId))
            .reduce((sum, c) => sum + (c.total || 0), 0);
    }

    get bankFilterCategories(): Array<{ categoriaId: string; codigo: string; nombre: string }> {
        if (this.isExpertUser) {
            if (!this.myExpertAssignments || !this.myExpertAssignments.categorias || this.myExpertAssignments.categorias.length === 0) {
                return [];
            }
            const fase = this.myExpertAssignments.faseActual || (this.myExpertAssignments.avanzadoGeneralesAt ? 'GENERAL' : 'ESPECIFICA');
            const filteredCats = this.myExpertAssignments.categorias.filter(c => fase === 'GENERAL' ? Boolean(c.comun) : !c.comun);
            return filteredCats.map(c => ({
                categoriaId: c.categoriaId,
                codigo: c.codigo,
                nombre: c.nombre
            }));
        }

        if (this.bankResumen && this.bankResumen.porCategoria.length > 0) {
            return this.bankResumen.porCategoria;
        }
        return this.processCategories.map(c => ({
            categoriaId: c.categoriaId,
            codigo: c.codigoSnapshot,
            nombre: c.nombreSnapshot
        }));
    }

    get bankFilterUniversities(): PrepProcessUniversity[] {
        if (this.bankUniversities && this.bankUniversities.length > 0) {
            return this.bankUniversities;
        }
        return this.processUniversities;
    }

    get isConfigFrozen(): boolean {
        return this.process?.estado !== 'BORRADOR';
    }

    get canDesignateResponsible(): boolean {
        return (
            this.isUniversityUser &&
            Boolean(this.myUniversityId) &&
            (this.process?.estado === 'BORRADOR' || this.process?.estado === 'RECEPCION_PREGUNTAS')
        );
    }

    get totalCuotasExamen(): number {
        return this.processCategories
            .filter(c => c.habilitada)
            .reduce((sum, c) => sum + (Number(c.cuotaExamen) || 0), 0);
    }

    get quotaDifference(): number {
        const total = this.totalPreguntas || 0;
        return this.totalCuotasExamen - total;
    }

    get availableMasterCategories(): PrepCategory[] {
        const existingIds = new Set(this.processCategories.map(c => c.categoriaId));
        return this.masterCategories.filter(c => !existingIds.has(c.id));
    }

    get availableMasterUniversities(): PrepUniversity[] {
        const existingIds = new Set(this.processUniversities.map(u => u.universidadId));
        return this.masterUniversities.filter(u => !existingIds.has(u.id));
    }

    get nextState(): string | null {
        switch (this.process?.estado) {
            case 'BORRADOR': return 'RECEPCION_PREGUNTAS';
            case 'RECEPCION_PREGUNTAS': return 'SELECCION_EXPERTOS';
            case 'SELECCION_EXPERTOS': return 'REVISION_EXAMEN';
            case 'REVISION_EXAMEN': return 'CERRADO';
            case 'CERRADO': return 'GENERADO';
            default: return null;
        }
    }

    private getReadinessCheck(target: string, code?: string): boolean | undefined {
        if (!this.processReadiness?.checks) return undefined;
        if (code) {
            const byCode = this.processReadiness.checks.find(c => c.code === code);
            if (byCode) return byCode.completed;
        }
        const matches = this.processReadiness.checks.filter(c => c.actionTarget === target);
        if (matches.length > 0) {
            return matches.every(c => c.completed);
        }
        return undefined;
    }

    get isStep1Completed(): boolean {
        const fromReadiness = this.getReadinessCheck('GENERAL');
        if (fromReadiness !== undefined) return fromReadiness;
        return !!(this.nombre && this.nombre.trim() && this.anio);
    }
    get isStep2Completed(): boolean {
        const fromReadiness = this.getReadinessCheck('STRUCTURE');
        if (fromReadiness !== undefined) return fromReadiness;
        return !!(this.totalPreguntas && this.numeroAlternativas && this.modo && this.zonaHoraria);
    }
    get isStep3Completed(): boolean {
        const fromReadiness = this.getReadinessCheck('CATEGORIES', 'CATEGORIAS_CUOTAS');
        if (fromReadiness !== undefined) return fromReadiness;
        return this.processCategories.length > 0 && this.quotaDifference === 0 && !!this.totalPreguntas;
    }
    get isStep4Completed(): boolean {
        const fromReadiness = this.getReadinessCheck('UNIVERSITIES');
        if (fromReadiness !== undefined) return fromReadiness;
        return this.processUniversities.filter(u => u.habilitada).length > 0;
    }
    get isStep5Completed(): boolean {
        const fromReadiness = this.getReadinessCheck('DECLARATION');
        if (fromReadiness !== undefined) return fromReadiness;
        return !!this.boundDeclaration;
    }
    get isStep6Completed(): boolean {
        const fromReadiness = this.getReadinessCheck('SCHEDULE');
        if (fromReadiness !== undefined) return fromReadiness;
        return !!(this.recepcionInicio && this.recepcionFin);
    }
    get isStep7Ready(): boolean {
        return !!this.processReadiness?.ready;
    }
    get canDownloadTemplate(): boolean {
        if (this.isUniversityUser && !this.compliance?.declaracionAceptada) return false;
        return (this.isUniversityUser || this.session.administrative);
    }

    goToDraftStep(target?: string | null): void {
        if (!target) {
            this.adminDraftStep = 1;
            return;
        }
        const t = target.toUpperCase();
        switch (t) {
            case 'GENERAL':
            case 'METADATA':
                this.adminDraftStep = 1;
                break;
            case 'STRUCTURE':
            case 'CONFIG':
                this.adminDraftStep = 2;
                break;
            case 'CATEGORIES':
                this.adminDraftStep = 3;
                break;
            case 'UNIVERSITIES':
                this.adminDraftStep = 4;
                break;
            case 'DECLARATION':
                this.adminDraftStep = 5;
                break;
            case 'SCHEDULE':
                this.adminDraftStep = 6;
                break;
            case 'REVIEW':
                this.adminDraftStep = 7;
                break;
            default:
                this.adminDraftStep = 1;
                break;
        }
    }

    async loadReadiness(procesoId: string): Promise<void> {
        this.processReadinessLoading = true;
        this.processReadinessError = null;
        try {
            this.processReadiness = await this.session.getProcessReadiness(procesoId);
        } catch (e: any) {
            this.processReadinessError = e?.error?.error?.message || 'Error al verificar requisitos de preparación.';
        } finally {
            this.processReadinessLoading = false;
        }
    }

    async loadSelectionReadiness(procesoId: string): Promise<void> {
        this.selectionReadinessLoading = true;
        this.selectionReadinessError = null;
        try {
            this.selectionReadiness = await this.session.getProcessSelectionReadiness(procesoId);
        } catch (e: any) {
            this.selectionReadinessError = e?.error?.error?.message || 'Error al verificar requisitos para selección por Comité Ad Hoc.';
        } finally {
            this.selectionReadinessLoading = false;
        }
    }

    async loadAvailableDeclarations(): Promise<void> {
        this.availableDeclarationsError = null;
        try {
            this.availableDeclarationVersions = await this.session.listAvailableDeclarations();
        } catch (e: any) {
            this.availableDeclarationVersions = [];
            this.availableDeclarationsError = preparationError(e);
        }
    }

    async loadBoundDeclaration(id?: string): Promise<void> {
        const procId = id ?? this.process?.id;
        if (!procId) return;
        try {
            this.boundDeclaration = await this.session.request<PrepProcessContent>(
                'GET',
                '/processes/' + encodeURIComponent(procId) + '/contents/DECLARACION'
            );
            this.boundDeclarationError = null;
        } catch (e: any) {
            if (e?.status === 404 || e?.error?.error?.code === 'PROCESS_CONTENT_NOT_FOUND' || e?.error?.error?.code === 'CONTENT_NOT_BOUND') {
                this.boundDeclaration = null;
                this.boundDeclarationError = null;
            } else {
                this.boundDeclaration = null;
                this.boundDeclarationError = preparationError(e);
            }
        }
    }

    openConfirmModal(qId: string, qCode: string): void {
        this.pendingConfirmQuestionId = qId;
        this.pendingConfirmQuestionCode = qCode;
        this.showConfirmModal = true;
    }

    cancelConfirmModal(): void {
        this.showConfirmModal = false;
        this.pendingConfirmQuestionId = null;
        this.pendingConfirmQuestionCode = '';
    }

    async executeConfirmedReservation(): Promise<void> {
        if (!this.pendingConfirmQuestionId) return;
        const qId = this.pendingConfirmQuestionId;
        const qCode = this.pendingConfirmQuestionCode;
        this.cancelConfirmModal();
        await this.confirmReservation(qId, qCode);
    }

    ngOnInit(): void {
        this.creating = this.route.snapshot.data['creating'] === true;
        if (this.creating) this.finishInitialDetailLoad();
        if (!this.creating) {
            void this.load();
        }
    }

    async load(): Promise<void> {
        const isInitialLoad = this.initialDetailLoading;
        if (isInitialLoad && this.initialDetailTimer === undefined) {
            this.initialDetailTimer = setTimeout(() => {
                this.initialDetailSpinnerVisible = true;
            }, 150);
        }
        this.busy = true;
        this.error = '';
        const id = this.route.snapshot.paramMap.get('id') ?? this.process?.id;
        if (!id) {
            this.busy = false;
            this.finishInitialDetailLoad();
            return;
        }

        try {
            this.process = await this.session.request<PrepProcessDetail>('GET', '/processes/' + encodeURIComponent(id));
            if (this.process.estado === 'SELECCION_EXPERTOS') {
                this.overrideEtapa = 'SELECCION';
                this.overrideAccion = this.process.etapaAbierta ? 'CERRAR' : 'ABRIR';
            } else if (this.process.estado === 'RECEPCION_PREGUNTAS') {
                this.overrideEtapa = 'RECEPCION';
                this.overrideAccion = this.process.etapaAbierta ? 'CERRAR' : 'ABRIR';
            }
            this.nombre = this.process.nombre;
            this.anio = this.process.anio;
            this.totalPreguntas = this.process.totalPreguntas;
            this.numeroAlternativas = this.process.numeroAlternativas;
            this.modo = this.process.modo || 'A';
            this.zonaHoraria = this.process.zonaHoraria || 'America/Lima';
            this.recepcionInicio = toDatetimeLocal(this.process.recepcionInicio);
            this.recepcionFin = toDatetimeLocal(this.process.recepcionFin);

            // Cargar contenido fijado (Declaración Jurada) cuando aplique
            if (!this.session.administrative || this.process.estado !== 'BORRADOR' || this.adminDraftStep === 5) {
                await this.loadBoundDeclaration(id);
            }

            if (this.session.administrative) {
                await this.loadAdminData(id);
            } else if (this.isUniversityUser) {
                await this.loadUniversityData(id);
            } else if (this.isExpertUser) {
                await this.loadExpertData(id);
            }

            if (this.canViewBank) {
                await Promise.all([
                    this.loadBankUniversities(id),
                    this.loadQuestionBank()
                ]);
            }
        } catch (e: any) {
            if (e?.error?.error?.code !== 'UNIVERSITY_ACCESS_CLOSED') {
                this.error = preparationError(e);
            }
        } finally {
            this.busy = false;
            if (isInitialLoad) this.finishInitialDetailLoad();
        }
    }

    private async loadAdminData(id: string): Promise<void> {
        const [catsRes, unisRes] = await Promise.all([
            this.session.request<{ items: PrepProcessCategory[] }>('GET', '/processes/' + encodeURIComponent(id) + '/categories'),
            this.session.request<{ items: PrepProcessUniversity[] }>('GET', '/processes/' + encodeURIComponent(id) + '/universities')
        ]);
        this.processCategories = catsRes.items || [];
        this.processUniversities = unisRes.items || [];

        if (this.process?.estado === 'BORRADOR') {
            try {
                const [mcRes, muRes] = await Promise.all([
                    this.session.request<{ items: PrepCategory[] }>('GET', '/categories?habilitada=true&limit=100'),
                    this.session.request<{ items: PrepUniversity[] }>('GET', '/universities?habilitada=true&limit=100'),
                ]);
                this.masterCategories = mcRes.items || [];
                this.masterUniversities = muRes.items || [];

                await Promise.all([
                    this.loadAvailableDeclarations(),
                    this.loadReadiness(id)
                ]);
                if (this.getReadinessCheck('DECLARATION') === true && !this.boundDeclaration) {
                    void this.loadBoundDeclaration(id);
                }
            } catch { /* Opcional en carga inicial */ }
        } else if (this.process?.estado === 'RECEPCION_PREGUNTAS') {
            await this.loadSelectionReadiness(id);
        }

        try {
            this.adminCorrections = await this.session.getCorrectionRequests(id);
        } catch {
            this.adminCorrections = [];
        }

        try {
            await this.loadDashboard(id);
            this.startPolling(id);
        } catch { /* Error handled in loadDashboard */ }

        try {
            await Promise.all([
                this.loadSelectionConfig(id),
                this.loadAssignedExperts(id),
                this.loadAvailableExperts(id),
                this.loadSelectionProgress(id)
            ]);
        } catch { /* Error handled */ }

        if (this.process?.estado === 'REVISION_EXAMEN' || this.process?.estado === 'CERRADO') {
            try {
                await this.loadReviewData(id);
            } catch { /* Error handled */ }
        }

        if (this.process?.estado === 'CERRADO' || this.process?.estado === 'GENERADO') {
            try {
                await Promise.all([
                    this.loadGenerationSummary(id),
                    this.loadTraceability(id, true)
                ]);
            } catch { /* Error handled */ }
        }
    }

    private async loadUniversityData(id: string): Promise<void> {
        this.complianceError = null;
        this.uploadsError = null;
        this.correctionsError = null;
        this.progressError = null;

        try {
            this.responsible = await this.session.request<PrepResponsibleDesignation | null>(
                'GET',
                '/processes/' + encodeURIComponent(id) + '/my-university/responsible'
            );
        } catch {
            this.responsible = null;
        }

        this.myUniversityId = await this.session.getMyUniversityId();
        if (this.myUniversityId) {
            if (!this.responsible && this.isUniversityUser && this.canDesignateResponsible) {
                const currentUserId = this.session.profile.value?.id;
                if (currentUserId) {
                    try {
                        this.responsible = await this.session.request<PrepResponsibleDesignation>(
                            'POST',
                            '/processes/' + encodeURIComponent(id) + '/my-university/responsible-designations',
                            { usuarioId: currentUserId }
                        );
                    } catch {
                        // Fallback seguro si no puede autodesignarse
                    }
                }
            }

            try {
                const membersRes = await this.session.request<{ items: PrepUniversityUser[] }>('GET', '/universities/' + encodeURIComponent(this.myUniversityId) + '/users');
                this.universityMembers = (membersRes.items || []).filter(u => u.habilitado);
            } catch {
                this.universityMembers = [];
            }

            try {
                this.compliance = await this.session.request<PrepUniversityCompliance>('GET', '/processes/' + encodeURIComponent(id) + '/universities/' + encodeURIComponent(this.myUniversityId) + '/compliance');
            } catch (e: any) {
                this.compliance = null;
                this.complianceError = e?.error?.error?.message || 'Error al consultar estado de cumplimiento institucional.';
            }

            try {
                this.uploads = await this.session.getProcessUploads(id);
                this.currentLote = this.uploads.find(u => u.esVigente) || null;
            } catch (e: any) {
                this.uploads = [];
                this.currentLote = null;
                this.uploadsError = e?.error?.error?.message || 'Error al consultar historial de cargas oficiales.';
            }

            try {
                const correctionsRes = await this.session.getCorrectionRequests(id);
                this.correctionHistory = correctionsRes;
                this.activeCorrection = correctionsRes.find(c => ['PENDIENTE', 'APROBADA'].includes(c.estado)) || correctionsRes[0] || null;
            } catch (e: any) {
                this.correctionHistory = [];
                this.activeCorrection = null;
                this.correctionsError = e?.error?.error?.message || 'Error al consultar solicitudes de corrección.';
            }

            try {
                this.myProgress = await this.session.getMyProgress(id);
            } catch (e: any) {
                this.myProgress = null;
                this.progressError = e?.error?.error?.message || 'Error al consultar avance institucional.';
            }
            this.autoSelectUniversityStep();
            this.preselectCandidateIfPossible();
        }
    }

    async loadAdminCompliance(): Promise<void> {
        if (!this.selectedUniForCompliance || !this.process) return;
        try {
            this.adminCompliance = await this.session.request<PrepUniversityCompliance>(
                'GET',
                '/processes/' + encodeURIComponent(this.process.id) + '/universities/' + encodeURIComponent(this.selectedUniForCompliance) + '/compliance'
            );
        } catch (e) {
            this.error = preparationError(e);
        }
    }

    async createProcess(): Promise<void> {
        if (this.busy) return;
        this.busy = true;
        this.error = '';
        try {
            const created = await this.session.request<PrepProcess>('POST', '/processes', {
                nombre: this.nombre.trim(),
                anio: Number(this.anio)
            });
            this.creating = false;
            await this.router.navigate(['/preparacion/processes', created.id]);
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async saveMetadata(): Promise<void> {
        if (this.busy || !this.process) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            const updated = await this.session.request<PrepProcess>(
                'PATCH',
                '/processes/' + this.process.id + '/metadata',
                { nombre: this.nombre.trim(), anio: Number(this.anio) },
                this.process.revision
            );
            this.process.nombre = updated.nombre;
            this.process.anio = updated.anio;
            this.process.revision = updated.revision;
            this.notice = 'Metadatos guardados con éxito.';
            if (this.process) void this.loadReadiness(this.process.id);
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async saveConfiguration(): Promise<void> {
        if (this.busy || !this.process) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            const updated = await this.session.request<PrepProcess>(
                'PUT',
                '/processes/' + this.process.id + '/configuration',
                {
                    totalPreguntas: Number(this.totalPreguntas),
                    numeroAlternativas: Number(this.numeroAlternativas),
                    modo: this.modo,
                    zonaHoraria: this.zonaHoraria.trim()
                },
                this.process.revision
            );
            this.process.totalPreguntas = updated.totalPreguntas;
            this.process.numeroAlternativas = updated.numeroAlternativas;
            this.process.modo = updated.modo;
            this.process.zonaHoraria = updated.zonaHoraria;
            this.process.revision = updated.revision;
            this.notice = 'Configuración estructural guardada con éxito.';
            if (this.process) void this.loadReadiness(this.process.id);
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    prepareSchedulePicker(field: 'recepcionInicio' | 'recepcionFin', event: Event): void {
        if (!this[field]) this[field] = toDatetimeLocal(new Date().toISOString());
        this.roundScheduleTime(field);
        const input = event.target as HTMLInputElement | null;
        if (input?.type === 'datetime-local') input.value = this[field];
    }

    roundScheduleTime(field: 'recepcionInicio' | 'recepcionFin'): void {
        const value = this[field];
        if (!value) return;
        const date = new Date(value);
        if (!Number.isFinite(date.getTime())) return;
        const minuteWithSeconds = date.getMinutes() + date.getSeconds() / 60 + date.getMilliseconds() / 60000;
        date.setMinutes(Math.round(minuteWithSeconds / 5) * 5, 0, 0);
        this[field] = toDatetimeLocal(date.toISOString());
    }

    async saveSchedule(): Promise<void> {
        if (this.busy || !this.process) return;
        this.roundScheduleTime('recepcionInicio');
        this.roundScheduleTime('recepcionFin');
        const start = new Date(this.recepcionInicio);
        const end = new Date(this.recepcionFin);
        if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) {
            this.error = 'Seleccione fechas y horas válidas para la recepción de preguntas.';
            return;
        }
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            const updated = await this.session.request<PrepProcess>(
                'PUT',
                '/processes/' + this.process.id + '/schedule',
                {
                    recepcionInicio: fromDatetimeLocal(this.recepcionInicio),
                    recepcionFin: fromDatetimeLocal(this.recepcionFin)
                },
                this.process.revision
            );
            this.process.recepcionInicio = updated.recepcionInicio;
            this.process.recepcionFin = updated.recepcionFin;
            this.process.seleccionInicio = updated.seleccionInicio;
            this.process.seleccionFin = updated.seleccionFin;
            this.process.revision = updated.revision;
            this.notice = 'Cronograma guardado con éxito.';
            if (this.process) void this.loadReadiness(this.process.id);
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    addCategory(): void {
        const cat = this.masterCategories.find(c => c.id === this.selectedCategoryToAdd);
        if (!cat) return;
        this.processCategories.push({
            id: '',
            procesoId: this.process?.id || '',
            categoriaId: cat.id,
            codigoSnapshot: cat.codigo,
            nombreSnapshot: cat.nombre,
            aportePorUniversidad: 5,
            cuotaExamen: 0,
            orden: this.processCategories.length + 1,
            comun: false,
            habilitada: true,
            revision: '1'
        });
        this.selectedCategoryToAdd = '';
    }

    addAllCategories(): void {
        const toAdd = [...this.availableMasterCategories];
        for (const cat of toAdd) {
            this.processCategories.push({
                id: '',
                procesoId: this.process?.id || '',
                categoriaId: cat.id,
                codigoSnapshot: cat.codigo,
                nombreSnapshot: cat.nombre,
                aportePorUniversidad: 5,
                cuotaExamen: 0,
                orden: this.processCategories.length + 1,
                comun: false,
                habilitada: true,
                revision: '1'
            });
        }
        this.selectedCategoryToAdd = '';
    }

    removeAllCategories(): void {
        this.processCategories = [];
    }

    moveCategory(index: number, delta: number): void {
        const target = index + delta;
        if (target < 0 || target >= this.processCategories.length) return;
        const item = this.processCategories.splice(index, 1)[0];
        this.processCategories.splice(target, 0, item);
        this.processCategories.forEach((c, idx) => c.orden = idx + 1);
    }

    removeCategory(index: number): void {
        this.processCategories.splice(index, 1);
        this.processCategories.forEach((c, idx) => c.orden = idx + 1);
    }

    async saveCategories(): Promise<void> {
        if (this.busy || !this.process) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            const payload = {
                categorias: this.processCategories.map((c, idx) => ({
                    categoriaId: c.categoriaId,
                    aportePorUniversidad: Number(c.aportePorUniversidad),
                    cuotaExamen: Number(c.cuotaExamen),
                    orden: idx + 1,
                    comun: Boolean(c.comun),
                    habilitada: Boolean(c.habilitada)
                }))
            };
            const updated = await this.session.request<{ items?: PrepProcessCategory[]; revision: string }>(
                'PUT',
                '/processes/' + this.process.id + '/categories',
                payload,
                this.process.revision
            );
            if (updated?.items) {
                this.processCategories = updated.items;
            }
            if (updated?.revision) {
                this.process.revision = updated.revision;
            }
            this.notice = 'Categorías ordenadas y cuotas guardadas con éxito.';
            if (this.process) void this.loadReadiness(this.process.id);
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    addUniversity(): void {
        const uni = this.masterUniversities.find(u => u.id === this.selectedUniversityToAdd);
        if (!uni) return;
        this.processUniversities.push({
            id: '',
            procesoId: this.process?.id || '',
            universidadId: uni.id,
            codigoSnapshot: uni.codigo,
            nombreSnapshot: uni.nombre,
            habilitada: true,
            revision: '1'
        });
        this.selectedUniversityToAdd = '';
    }

    addAllUniversities(): void {
        const toAdd = [...this.availableMasterUniversities];
        for (const uni of toAdd) {
            this.processUniversities.push({
                id: '',
                procesoId: this.process?.id || '',
                universidadId: uni.id,
                codigoSnapshot: uni.codigo,
                nombreSnapshot: uni.nombre,
                habilitada: true,
                revision: '1'
            });
        }
        this.selectedUniversityToAdd = '';
    }

    removeAllUniversities(): void {
        this.processUniversities = [];
    }

    removeUniversity(index: number): void {
        this.processUniversities.splice(index, 1);
    }

    async saveUniversities(): Promise<void> {
        if (this.busy || !this.process) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            const payload = {
                universidades: this.processUniversities.map(u => ({
                    universidadId: u.universidadId,
                    habilitada: Boolean(u.habilitada)
                }))
            };
            const updated = await this.session.request<{ items?: PrepProcessUniversity[]; revision: string }>(
                'PUT',
                '/processes/' + this.process.id + '/universities',
                payload,
                this.process.revision
            );
            if (updated?.items) {
                this.processUniversities = updated.items;
            }
            if (updated?.revision) {
                this.process.revision = updated.revision;
            }
            this.notice = 'Universidades participantes guardadas con éxito.';
            if (this.process) void this.loadReadiness(this.process.id);
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async bindDeclaration(): Promise<void> {
        if (this.busy || !this.process || !this.selectedVersionIdToBind) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            const updated = await this.session.request<PrepProcess>(
                'PUT',
                '/processes/' + this.process.id + '/contents/DECLARACION',
                { versionId: this.selectedVersionIdToBind },
                this.process.revision
            );
            this.process.revision = updated.revision;
            this.selectedVersionIdToBind = '';
            this.notice = 'Versión de Declaración Jurada vinculada al proceso con éxito.';
            await this.loadBoundDeclaration();
            if (this.process) void this.loadReadiness(this.process.id);
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async executeTransition(destino: string, forzar = false): Promise<void> {
        if (this.busy || !this.process) return;
        if (forzar && !window.confirm('¿Confirma el avance a la selección por Comité con requisitos pendientes?')) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            const updated = await this.session.request<PrepProcess>(
                'POST',
                '/processes/' + this.process.id + '/transitions',
                { destino, motivo: this.transitionMotivo.trim() || undefined, forzar },
                this.process.revision
            );
            this.process.revision = updated.revision;
            this.transitionMotivo = '';
            this.notice = `Transición a ${destino} ejecutada con éxito.`;
            await this.load();
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async applyOverride(): Promise<void> {
        if (this.busy || !this.process || !this.overrideMotivo.trim()) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            const updated = await this.session.request<PrepProcess>(
                'POST',
                '/processes/' + this.process.id + '/stage-overrides',
                {
                    etapa: this.overrideEtapa,
                    accion: this.overrideAccion,
                    motivo: this.overrideMotivo.trim()
                },
                this.process.revision
            );
            this.process.revision = updated.revision;
            this.overrideMotivo = '';
            this.notice = 'Override de etapa aplicado con éxito.';
            await this.load();
        } catch (e: any) {
            if (e?.status === 412 || e?.error?.error?.code === 'REVISION_MISMATCH') {
                try {
                    await this.load();
                    const retryUpdated = await this.session.request<PrepProcess>(
                        'POST',
                        '/processes/' + this.process.id + '/stage-overrides',
                        {
                            etapa: this.overrideEtapa,
                            accion: this.overrideAccion,
                            motivo: this.overrideMotivo.trim()
                        },
                        this.process.revision
                    );
                    this.process.revision = retryUpdated.revision;
                    this.overrideMotivo = '';
                    this.notice = 'Override de etapa aplicado con éxito.';
                    await this.load();
                    return;
                } catch (retryErr) {
                    this.error = preparationError(retryErr);
                    return;
                }
            }
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async removeOverride(overrideId: string): Promise<void> {
        if (this.busy || !this.process) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            const updated = await this.session.request<PrepProcess>(
                'DELETE',
                '/processes/' + this.process.id + '/stage-overrides/' + encodeURIComponent(overrideId),
                undefined,
                this.process.revision
            );
            this.process.revision = updated.revision;
            this.notice = 'Override cancelado con éxito.';
            await this.load();
        } catch (e: any) {
            if (e?.status === 412 || e?.error?.error?.code === 'REVISION_MISMATCH') {
                try {
                    await this.load();
                    if (this.process?.override?.id === overrideId) {
                        const retryUpdated = await this.session.request<PrepProcess>(
                            'DELETE',
                            '/processes/' + this.process.id + '/stage-overrides/' + encodeURIComponent(overrideId),
                            undefined,
                            this.process.revision
                        );
                        this.process.revision = retryUpdated.revision;
                        this.notice = 'Override cancelado con éxito.';
                        await this.load();
                        return;
                    } else {
                        this.notice = 'El override ya no se encuentra activo.';
                        return;
                    }
                } catch (retryErr) {
                    this.error = preparationError(retryErr);
                    return;
                }
            }
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    // University methods
    initiateDesignation(): void {
        this.markDesignationFormTouched();
        this.error = '';
        if (!this.process) {
            this.error = 'No se ha seleccionado ningún proceso de examen activo.';
            return;
        }
        if (!this.canDesignateResponsible) {
            this.error = 'No tiene permisos para designar al responsable oficial o la etapa actual no lo permite.';
            return;
        }
        if (!this.selectedUserId) {
            this.error = 'Debe seleccionar un usuario de su universidad para designarlo como responsable oficial titular.';
            return;
        }
        if (!this.isDesignationFormValid) {
            this.error = 'Complete correctamente todos los campos del formulario de designación.';
            return;
        }
        this.pendingDesignationMember = this.universityMembers.find(u => u.id === this.selectedUserId) || null;
        this.showDesignationConfirmModal = true;
    }

    cancelDesignation(): void {
        this.showDesignationConfirmModal = false;
        this.pendingDesignationMember = null;
    }

    async confirmDesignation(): Promise<void> {
        if (this.busy) return;
        this.showDesignationConfirmModal = false;
        await this.designateResponsible();
    }

    async designateResponsible(): Promise<void> {
        if (this.busy) return;
        this.error = '';
        this.notice = '';
        if (!this.process) {
            this.error = 'No se ha seleccionado ningún proceso de examen activo.';
            return;
        }
        if (!this.canDesignateResponsible) {
            this.error = 'No tiene permisos para designar al responsable oficial o la etapa actual no lo permite.';
            return;
        }
        if (!this.selectedUserId) {
            this.error = 'Debe seleccionar un usuario de su universidad para designarlo como responsable oficial titular.';
            return;
        }
        this.markDesignationFormTouched();
        if (!this.isDesignationFormValid) {
            this.error = 'Complete correctamente todos los campos del formulario de designación.';
            return;
        }
        this.busy = true;
        try {
            await this.session.request<PrepResponsibleDesignation>(
                'POST',
                '/processes/' + this.process.id + '/my-university/responsible-designations',
                {
                    usuarioId: this.selectedUserId,
                    cargo: this.respCargo.trim() || undefined,
                    telefono: this.respTelefono.trim() || undefined,
                    correo: this.respCorreo.trim() || undefined
                }
            );
            this.notice = 'Responsable oficial designado con éxito.';
            this.selectedUserId = '';
            this.respCargo = '';
            this.respTelefono = '';
            this.respCorreo = '';
            this.respCargoTouched = false;
            this.respTelefonoTouched = false;
            this.respCorreoTouched = false;
            this.pendingDesignationMember = null;
            this.showRotationForm = false;
            this.universityStep = 2;
            await this.load();
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async acceptDeclaration(): Promise<void> {
        if (this.busy || !this.process || !this.boundDeclaration || !this.aceptoDeclaration) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            await this.session.request<any>(
                'POST',
                '/processes/' + this.process.id + '/my-university/declaration-acceptances',
                {
                    versionId: this.boundDeclaration.versionId,
                    digest: this.boundDeclaration.textoDigest,
                    acepto: true
                }
            );
            this.notifySuccess('Declaración Jurada aceptada', 'Declaración Jurada aceptada formalmente con éxito.');
            this.aceptoDeclaration = false;
            if (this.compliance) {
                this.compliance.declaracionAceptada = true;
            }
            this.setUniversityStep(3, true);
            await this.load();
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    // Phase 4C: Question upload and correction flow methods
    get canUploadQuestions(): boolean {
        return (
            this.isUniversityUser &&
            this.process?.estado === 'RECEPCION_PREGUNTAS' &&
            Boolean(this.process?.etapaAbierta) &&
            Boolean(this.compliance?.declaracionAceptada) &&
            Boolean(this.responsible?.esTitularActual)
        );
    }

    async downloadTemplate(): Promise<void> {
        if (!this.process) return;
        this.busy = true;
        this.error = '';
        try {
            const blob = await this.session.downloadProcessTemplate(this.process.id);
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `plantilla_preguntas_${this.process.id}.xlsx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    onFileSelected(event: any): void {
        const file = event?.target?.files?.[0];
        if (file) {
            if (!file.name.toLowerCase().endsWith('.xlsx')) {
                this.error = 'El archivo debe tener extensión .xlsx';
                this.selectedFile = null;
                return;
            }
            if (file.size > 5 * 1024 * 1024) {
                this.error = 'El archivo excede el tamaño máximo permitido de 5 MB';
                this.selectedFile = null;
                return;
            }
            this.selectedFile = file;
            this.error = '';
            this.validationErrors = [];
        }
    }

    private generateIdempotencyKey(): string {
        if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
            return crypto.randomUUID();
        }
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r = (Math.random() * 16) | 0;
            const v = c === 'x' ? r : (r & 0x3) | 0x8;
            return v.toString(16);
        });
    }

    async uploadBatch(): Promise<void> {
        if (this.busy || !this.process || !this.selectedFile) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        this.validationErrors = [];
        const key = this.generateIdempotencyKey();
        try {
            const res = await this.session.uploadQuestionBatch(this.process.id, this.selectedFile, key);
            this.notice = `Carga oficial v${res.numeroVersion} validada y registrada con éxito (${res.conteoPreguntas} preguntas).`;
            this.selectedFile = null;
            await this.load();
        } catch (e) {
            this.validationErrors = extractValidationErrors(e);
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async submitCorrection(): Promise<void> {
        if (this.busy || !this.process || !this.motivoCorreccion.trim()) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        const key = this.generateIdempotencyKey();
        try {
            await this.session.createCorrectionRequest(this.process.id, this.motivoCorreccion.trim(), key);
            this.notice = 'Solicitud de corrección enviada con éxito.';
            this.motivoCorreccion = '';
            this.showCorrectionForm = false;
            await this.load();
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    onCategoryFileSelected(event: any, categoriaId: string): void {
        const file = event?.target?.files?.[0];
        if (file) {
            if (!file.name.toLowerCase().endsWith('.xlsx')) {
                this.categoryUploadError[categoriaId] = 'El archivo debe tener extensión .xlsx';
                delete this.categorySelectedFiles[categoriaId];
                return;
            }
            if (file.size > 5 * 1024 * 1024) {
                this.categoryUploadError[categoriaId] = 'El archivo excede el tamaño máximo permitido de 5 MB';
                delete this.categorySelectedFiles[categoriaId];
                return;
            }
            this.categorySelectedFiles[categoriaId] = file;
            this.categoryUploadError[categoriaId] = '';
            this.categoryValidationErrors[categoriaId] = [];
        }
    }

    async downloadCategoryTemplate(cat: { categoriaId: string; codigo: string }): Promise<void> {
        if (!this.process) return;
        this.busy = true;
        this.error = '';
        try {
            const blob = await this.session.downloadProcessTemplate(this.process.id, cat.categoriaId);
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `plantilla_${cat.codigo}_${this.process.id}.xlsx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async uploadCategoryBatch(cat: { categoriaId: string; codigo: string; nombre?: string }): Promise<void> {
        const file = this.categorySelectedFiles[cat.categoriaId];
        if (this.busy || !this.process || !file) return;
        this.categoryUploading[cat.categoriaId] = true;
        this.categoryUploadError[cat.categoriaId] = '';
        this.categoryValidationErrors[cat.categoriaId] = [];
        this.error = '';
        this.notice = '';
        const key = this.generateIdempotencyKey();
        try {
            const res = await this.session.uploadQuestionBatch(this.process.id, file, cat.categoriaId, key);
            const categoryName = cat.nombre || cat.codigo;
            this.notifySuccess(
                'Carga registrada correctamente',
                `${categoryName}: ${res.conteoPreguntas} preguntas registradas en la carga oficial v${res.numeroVersion}.`
            );
            delete this.categorySelectedFiles[cat.categoriaId];
            await this.load();
        } catch (e: any) {
            if (e?.error?.error?.code !== 'UNIVERSITY_ACCESS_CLOSED') {
                this.categoryValidationErrors[cat.categoriaId] = extractValidationErrors(e);
                this.categoryUploadError[cat.categoriaId] = preparationError(e);
            }
        } finally {
            this.categoryUploading[cat.categoriaId] = false;
        }
    }


    openCategoryDeclareEmpty(cat: { categoriaId: string }): void {
        if (!this.compliance?.declaracionAceptada) {
            this.setUniversityStep(2);
            this.notifyWarn('Declaración Jurada Requerida', 'Debe aceptar la Declaración Jurada antes de gestionar categorías.');
            return;
        }
        this.categoryDeclareEmptyModals[cat.categoriaId] = true;
    }

    async confirmDeclareEmpty(cat: { categoriaId: string; procesoCategoriaId?: string; nombre: string }): Promise<void> {
        if (this.busy || !this.process) return;
        const catId = cat.procesoCategoriaId || cat.categoriaId;
        this.categoryDeclaringEmpty[cat.categoriaId] = true;
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            await this.session.declareEmptyCategory(this.process.id, catId);
            this.categoryDeclareEmptyModals[cat.categoriaId] = false;
            this.notifySuccess('Declaración Registrada', `Se declaró formalmente sin preguntas para ${cat.nombre}.`);
            await this.loadUniversityData(this.process.id);
        } catch (e: any) {
            if (e?.error?.error?.code !== 'UNIVERSITY_ACCESS_CLOSED') {
                this.error = preparationError(e);
                this.notifyError('Error al registrar declaración', this.error);
            }
        } finally {
            this.categoryDeclaringEmpty[cat.categoriaId] = false;
            this.busy = false;
        }
    }

    openCategoryCorrection(cat: { categoriaId: string }): void {
        this.categoryCorrectionModals[cat.categoriaId] = true;
        this.categoryMotivoCorreccion[cat.categoriaId] = '';
    }

    async submitCategoryCorrection(cat: { categoriaId: string; codigo?: string }): Promise<void> {
        const motivo = this.categoryMotivoCorreccion[cat.categoriaId];
        if (this.busy || !this.process || !motivo?.trim()) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        const key = this.generateIdempotencyKey();
        try {
            await this.session.createCorrectionRequest(
                this.process.id,
                { motivo: motivo.trim(), categoriaId: cat.categoriaId },
                key
            );
            this.notice = `Solicitud de corrección para categoría ${cat.codigo || ''} enviada con éxito.`;
            this.categoryCorrectionModals[cat.categoriaId] = false;
            delete this.categoryMotivoCorreccion[cat.categoriaId];
            await this.load();
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async viewCategoryQuestions(cat: { categoriaId: string }): Promise<void> {
        if (!this.canViewBank) return;
        this.bankCategoryFilter = cat.categoriaId;
        await this.loadQuestionBank(true);
        const el = document.getElementById('banco-preguntas-section');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
    }

    openResolutionModal(req: PrepCorrectionRequest, decision: 'APROBAR' | 'RECHAZAR'): void {
        this.resolvingCorrection = req;
        this.resolutionDecision = decision;
        this.resolutionMotivo = '';
        this.showResolutionModal = true;
    }

    async submitResolution(): Promise<void> {
        if (this.busy || !this.process || !this.resolvingCorrection) return;
        if (this.resolutionDecision === 'RECHAZAR' && !this.resolutionMotivo.trim()) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        const key = this.generateIdempotencyKey();
        try {
            await this.session.resolveCorrectionRequest(
                this.process.id,
                this.resolvingCorrection.id,
                this.resolutionDecision,
                this.resolutionMotivo.trim() || undefined,
                key,
            );

            this.notice = `Solicitud de corrección ${this.resolutionDecision === 'APROBAR' ? 'aprobada' : 'rechazada'} con éxito.`;
            this.showResolutionModal = false;
            this.resolvingCorrection = null;
            await this.load();
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    // Phase 5A: Dashboard & Monitoring methods
    ngOnDestroy(): void {
        this.closeLineageModal();
        this.finishInitialDetailLoad();
        this.closeQuestionDetail();
        this.stopPolling();
        this.clearActiveToasts();
    }

    getMatrixCell(universidadId: string, procesoCategoriaId: string): PrepDashboardMatrixCell | undefined {
        return this.matrixCellMap.get(`${universidadId}:${procesoCategoriaId}`);
    }

    getMatrixCellClass(universidadId: string, procesoCategoriaId: string): string {
        const cell = this.getMatrixCell(universidadId, procesoCategoriaId);
        if (!cell || cell.recibido === 0) return 'matrix-cell-empty';
        if (cell.completo) return 'matrix-cell-ok';
        return 'matrix-cell-partial';
    }

    getMatrixCellText(universidadId: string, procesoCategoriaId: string): string {
        const cell = this.getMatrixCell(universidadId, procesoCategoriaId);
        if (!cell) return '0';
        return `${cell.recibido}/${cell.esperado}`;
    }

    async loadDashboard(id?: string, isBackground = false): Promise<void> {
        const targetId = id || this.process?.id;
        if (!targetId) return;
        if (!isBackground) this.busy = true;
        try {
            const [summary, cats, unis, matrix, activity] = await Promise.all([
                this.session.getDashboard(targetId),
                this.session.getDashboardCategories(targetId),
                this.session.getDashboardUniversities(targetId),
                this.session.getDashboardMatrix(targetId),
                this.session.getDashboardActivity(targetId, 50)
            ]);
            this.dashboardSummary = summary;
            if (this.process && summary) {
                this.process.etapaAbierta = summary.etapaAbierta;
            }
            this.dashboardCategories = cats;
            this.dashboardUniversities = unis;
            this.dashboardMatrix = matrix;
            this.dashboardActivity = activity;

            this.matrixCellMap.clear();
            if (matrix?.celdas) {
                for (const cell of matrix.celdas) {
                    this.matrixCellMap.set(`${cell.universidadId}:${cell.procesoCategoriaId}`, cell);
                }
            }
        } catch (e) {
            if (!isBackground) {
                this.error = preparationError(e);
            }
            throw e;
        } finally {
            if (!isBackground) this.busy = false;
        }
    }

    async refreshDashboard(): Promise<void> {
        if (!this.process) return;
        await this.loadDashboard(this.process.id);
    }

    startPolling(id: string): void {
        this.stopPolling();
        this.pollingActive = true;
        this.consecutiveErrors = 0;
        this.pollingTimer = setInterval(async () => {
            if (!this.pollingActive) return;
            try {
                await this.loadDashboard(id, true);
                this.consecutiveErrors = 0;
            } catch {
                this.consecutiveErrors++;
                if (this.consecutiveErrors >= 3) {
                    this.stopPolling();
                    this.error = 'Auto-refresco pausado por fallos continuos de red.';
                }
            }
        }, 5000);
    }

    stopPolling(): void {
        if (this.pollingTimer) {
            clearInterval(this.pollingTimer);
            this.pollingTimer = null;
        }
        this.pollingActive = false;
    }

    togglePolling(): void {
        if (this.pollingActive) {
            this.stopPolling();
        } else {
            const id = this.process?.id;
            if (id) {
                this.consecutiveErrors = 0;
                this.startPolling(id);
            }
        }
    }

    async loadMyProgress(id?: string): Promise<void> {
        const targetId = id || this.process?.id;
        if (!targetId) return;
        try {
            this.myProgress = await this.session.getMyProgress(targetId);
        } catch {
            // Keep prior progress or handle error
        }
    }

    async loadQuestionBank(resetOffset = false): Promise<void> {
        const id = this.process?.id;
        if (!id || !this.canViewBank) return;
        if (resetOffset) this.bankOffset = 0;

        if (this.isExpertUser && this.bankCategoryFilter) {
            const valid = this.bankFilterCategories.some(c => c.categoriaId === this.bankCategoryFilter);
            if (!valid) {
                this.bankCategoryFilter = '';
            }
        }

        this.bankLoading = true;
        try {
            const bankParams: any = {
                limit: this.bankLimit,
                offset: this.bankOffset,
                categoriaId: this.bankCategoryFilter || undefined,
                universidadId: this.bankUniversityFilter ? this.bankUniversityFilter : undefined,
            };
            if (this.bankSelectionStateFilter) {
                bankParams.selectionState = this.bankSelectionStateFilter;
            }
            const res = await this.session.getQuestionBank(id, bankParams);
            this.bankQuestions = res.items || [];
            this.bankPagination = res.pagination || null;
            this.bankResumen = res.resumen || null;
        } catch {
            this.bankQuestions = [];
        } finally {
            this.bankLoading = false;
        }
    }

    async loadBankUniversities(id: string): Promise<void> {
        try {
            const res = await this.session.request<{ items: PrepProcessUniversity[] }>(
                'GET',
                '/processes/' + encodeURIComponent(id) + '/universities?conBanco=true'
            );
            this.bankUniversities = res.items || [];
        } catch {
            this.bankUniversities = [];
        }
    }

    async onBankFilterChange(): Promise<void> {
        this.closeQuestionDetail();
        await this.loadQuestionBank(true);
    }

    async refreshQuestionBank(resetOffset = false): Promise<void> {
        this.closeQuestionDetail();
        const id = this.process?.id;
        if (id) {
            void this.loadBankUniversities(id);
        }
        await this.loadQuestionBank(resetOffset);
    }

    async onBankPageChange(newOffset: number): Promise<void> {
        this.closeQuestionDetail();
        this.bankOffset = Math.max(newOffset, 0);
        await this.loadQuestionBank();
    }

    async openQuestionDetail(q: PrepBankQuestion): Promise<void> {
        const id = this.process?.id;
        if (!id) return;
        if (this.isQuestionDetailOpen(q)) {
            this.closeQuestionDetail();
            return;
        }
        const request = ++this.questionDetailRequest;
        this.selectedBankQuestion = q;
        this.showQuestionModal = true;
        this.questionDetailLoading = true;
        this.questionDetailError = false;
        try {
            const detail = await this.session.getQuestionDetail(id, q.id);
            if (request === this.questionDetailRequest && this.selectedBankQuestion?.id === q.id && detail?.id === q.id) {
                this.selectedBankQuestion = detail;
            }
        } catch {
            if (request === this.questionDetailRequest) this.questionDetailError = true;
            // Keep preliminary data from row.
        } finally {
            if (request === this.questionDetailRequest) this.questionDetailLoading = false;
        }
    }

    closeQuestionDetail(): void {
        ++this.questionDetailRequest;
        this.showQuestionModal = false;
        this.selectedBankQuestion = null;
        this.questionDetailLoading = false;
        this.questionDetailError = false;
    }

    async toggleReservedQuestionDetail(item: MySelectedQuestionItemDto): Promise<void> {
        const id = this.process?.id;
        if (!id || !item) return;
        if (this.isReservedQuestionDetailOpen(item)) {
            this.closeReservedQuestionDetail();
            return;
        }
        const request = ++this.reservedDetailRequest;
        this.selectedReservedQuestion = {
            id: item.preguntaId,
            codigoOriginal: item.codigoOriginal,
            categoria: {
                id: item.categoriaId,
                codigo: item.categoriaCodigo,
                nombre: item.categoriaNombre,
                orden: 0
            }
        } as unknown as PrepBankQuestion;
        this.showReservedDetail = true;
        this.reservedDetailLoading = true;
        this.reservedDetailError = false;
        try {
            const detail = await this.session.getQuestionDetail(id, item.preguntaId);
            if (request === this.reservedDetailRequest && this.selectedReservedQuestion?.id === item.preguntaId && detail?.id === item.preguntaId) {
                this.selectedReservedQuestion = detail;
            }
        } catch {
            if (request === this.reservedDetailRequest) this.reservedDetailError = true;
        } finally {
            if (request === this.reservedDetailRequest) this.reservedDetailLoading = false;
        }
    }

    closeReservedQuestionDetail(): void {
        ++this.reservedDetailRequest;
        this.showReservedDetail = false;
        this.selectedReservedQuestion = null;
        this.reservedDetailLoading = false;
        this.reservedDetailError = false;
    }

    async toggleConfirmedQuestionDetail(item: MySelectedQuestionItemDto): Promise<void> {
        const id = this.process?.id;
        if (!id || !item) return;
        if (this.isConfirmedQuestionDetailOpen(item)) {
            this.closeConfirmedQuestionDetail();
            return;
        }
        const request = ++this.confirmedDetailRequest;
        this.selectedConfirmedQuestion = {
            id: item.preguntaId,
            codigoOriginal: item.codigoOriginal,
            categoria: {
                id: item.categoriaId,
                codigo: item.categoriaCodigo,
                nombre: item.categoriaNombre,
                orden: 0
            }
        } as unknown as PrepBankQuestion;
        this.showConfirmedDetail = true;
        this.confirmedDetailLoading = true;
        this.confirmedDetailError = false;
        try {
            const detail = await this.session.getQuestionDetail(id, item.preguntaId);
            if (request === this.confirmedDetailRequest && this.selectedConfirmedQuestion?.id === item.preguntaId && detail?.id === item.preguntaId) {
                this.selectedConfirmedQuestion = detail;
            }
        } catch {
            if (request === this.confirmedDetailRequest) this.confirmedDetailError = true;
        } finally {
            if (request === this.confirmedDetailRequest) this.confirmedDetailLoading = false;
        }
    }

    closeConfirmedQuestionDetail(): void {
        ++this.confirmedDetailRequest;
        this.showConfirmedDetail = false;
        this.selectedConfirmedQuestion = null;
        this.confirmedDetailLoading = false;
        this.confirmedDetailError = false;
    }

    // Phase 6A: Selection Config & Expert Assignment Methods
    async refreshExpertsAndConfig(): Promise<void> {
        if (!this.process?.id) return;
        this.busy = true;
        try {
            await Promise.all([
                this.loadSelectionConfig(this.process.id),
                this.loadAssignedExperts(this.process.id),
                this.loadAvailableExperts(this.process.id),
                this.loadSelectionProgress(this.process.id),
            ]);
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async loadSelectionConfig(id: string): Promise<void> {
        try {
            this.selectionConfig = await this.session.getSelectionConfig(id);
        } catch {
            this.selectionConfig = null;
        }
    }

    async loadAssignedExperts(id: string): Promise<void> {
        this.assignedExpertsError = '';
        try {
            this.assignedExperts = await this.session.listAssignedExperts(id);
        } catch (e) {
            this.assignedExpertsError = 'No se pudo consultar miembros del Comité asignados: ' + preparationError(e);
        }
    }

    async loadAvailableExperts(id: string): Promise<void> {
        this.availableExpertsError = '';
        try {
            this.availableExperts = await this.session.listAvailableExperts(id);
        } catch (e) {
            this.availableExpertsError = 'No se pudo consultar miembros del Comité disponibles: ' + preparationError(e);
        }
    }

    async assignExpertToProcess(): Promise<void> {
        if (!this.process?.id || !this.selectedExpertUserId) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            await this.session.assignExpert(this.process.id, this.selectedExpertUserId);
            this.notice = 'Miembro del Comité asignado exitosamente al proceso.';
            this.selectedExpertUserId = '';
            await Promise.all([
                this.loadAssignedExperts(this.process.id),
                this.loadAvailableExperts(this.process.id),
                this.loadSelectionConfig(this.process.id),
            ]);
            this.process = await this.session.request<PrepProcessDetail>('GET', '/processes/' + encodeURIComponent(this.process.id));
            if (this.process.estado === 'RECEPCION_PREGUNTAS') await this.loadSelectionReadiness(this.process.id);
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async toggleExpertStatus(expert: ProcessExpertDto): Promise<void> {
        if (!this.process?.id) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            await this.session.updateExpertEnabled(this.process.id, expert.id, !expert.habilitado, expert.revision);
            this.notice = `Miembro del Comité ${expert.habilitado ? 'deshabilitado' : 'habilitado'} exitosamente.`;
            await Promise.all([
                this.loadAssignedExperts(this.process.id),
                this.loadSelectionConfig(this.process.id),
            ]);
            this.process = await this.session.request<PrepProcessDetail>('GET', '/processes/' + encodeURIComponent(this.process.id));
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async openReplaceExpert(expert: ProcessExpertDto): Promise<void> {
        if (!this.process?.id || !expert.habilitado ||
            !['BORRADOR', 'RECEPCION_PREGUNTAS'].includes(this.process.estado)) return;
        this.replacingExpert = expert;
        this.replacementUserId = '';
        this.replacementError = '';
        await this.loadAvailableExperts(this.process.id);
    }

    closeReplaceExpert(): void {
        if (this.busy) return;
        this.replacingExpert = null;
        this.replacementUserId = '';
        this.replacementError = '';
    }

    async confirmReplaceExpert(): Promise<void> {
        const processId = this.process?.id;
        const previous = this.replacingExpert;
        const replacementId = this.replacementUserId;
        if (!processId || !previous || !replacementId || this.busy) return;
        this.busy = true;
        this.replacementError = '';
        try {
            await this.session.replaceExpert(processId, previous.id, replacementId, previous.revision);
            this.replacingExpert = null;
            this.replacementUserId = '';
            this.notice = 'Miembro del Comité cambiado. El sustituto recibió las mismas categorías.';
            await Promise.all([
                this.loadAssignedExperts(processId),
                this.loadAvailableExperts(processId),
                this.loadSelectionConfig(processId),
            ]);
            this.process = await this.session.request<PrepProcessDetail>('GET', '/processes/' + encodeURIComponent(processId));
            if (this.process.estado === 'RECEPCION_PREGUNTAS') await this.loadSelectionReadiness(processId);
        } catch (e) {
            this.replacementError = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async removeExpertAssignment(expert: ProcessExpertDto): Promise<void> {
        if (!this.process?.id) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        try {
            await this.session.unassignExpert(this.process.id, expert.id, expert.revision);
            this.notice = 'Asignación de miembro del Comité eliminada exitosamente.';
            await Promise.all([
                this.loadAssignedExperts(this.process.id),
                this.loadAvailableExperts(this.process.id),
                this.loadSelectionConfig(this.process.id),
            ]);
            this.process = await this.session.request<PrepProcessDetail>('GET', '/processes/' + encodeURIComponent(this.process.id));
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    openCategoryEditor(expert: ProcessExpertDto): void {
        this.editingExpertCategories = expert;
        this.selectedProcessCategoryIdsForExpert = {};
        for (const cat of expert.categorias) {
            this.selectedProcessCategoryIdsForExpert[cat.procesoCategoriaId] = true;
        }
        this.showCategoryEditorModal = true;
    }

    closeCategoryEditor(): void {
        this.showCategoryEditorModal = false;
        this.editingExpertCategories = null;
    }

    async saveExpertCategories(): Promise<void> {
        if (!this.process?.id || !this.editingExpertCategories) return;
        this.busy = true;
        this.error = '';
        this.notice = '';
        const selectedIds = Object.keys(this.selectedProcessCategoryIdsForExpert).filter(
            k => this.selectedProcessCategoryIdsForExpert[k]
        );
        try {
            await this.session.updateExpertCategories(
                this.process.id,
                this.editingExpertCategories.id,
                selectedIds,
                this.editingExpertCategories.revision
            );
            this.notice = 'Categorías de miembro del Comité actualizadas exitosamente.';
            this.closeCategoryEditor();
            await Promise.all([
                this.loadAssignedExperts(this.process.id),
                this.loadSelectionConfig(this.process.id),
            ]);
            this.process = await this.session.request<PrepProcessDetail>('GET', '/processes/' + encodeURIComponent(this.process.id));
            if (this.process.estado === 'RECEPCION_PREGUNTAS') await this.loadSelectionReadiness(this.process.id);
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.busy = false;
        }
    }

    async loadExpertData(id: string): Promise<void> {
        try {
            this.myExpertAssignments = await this.session.getMyAssignments(id);
            if (this.myExpertAssignments?.categorias) {
                this.myExpertAssignments.categorias.sort((a, b) => {
                    const aComun = a.comun ? 1 : 0;
                    const bComun = b.comun ? 1 : 0;
                    if (aComun !== bComun) return aComun - bComun;
                    return (a.orden || 0) - (b.orden || 0);
                });
            }
        } catch {
            this.myExpertAssignments = null;
        }
        try {
            const unisRes = await this.session.request<{ items: PrepProcessUniversity[] }>(
                'GET',
                '/processes/' + encodeURIComponent(id) + '/universities?conBanco=true'
            );
            this.processUniversities = unisRes.items || [];
            this.bankUniversities = unisRes.items || [];
        } catch {
            this.processUniversities = [];
            this.bankUniversities = [];
        }
        try {
            await Promise.all([
                this.loadSelectionProgress(id),
                this.loadMySelection(id)
            ]);
        } catch { /* Optional in early stages */ }
        if (this.process?.estado === 'REVISION_EXAMEN') {
            try {
                await this.loadReviewData(id);
            } catch { /* Optional */ }
        }
    }

    isCategoryCovered(procesoCategoriaId: string): boolean {
        if (!this.selectionProgress?.categorias?.length) return false;
        const cat = this.selectionProgress.categorias.find(c => c.procesoCategoriaId === procesoCategoriaId);
        return !!cat && (cat.completada || cat.confirmadas >= cat.cuotaExamen);
    }

    isMyCategoryCompleted(cat: ExpertMyAssignmentCategoryDto): boolean {
        if (cat.bloqueada) return false;
        const quota = cat.cuotaIndividual != null ? cat.cuotaIndividual : cat.cuotaExamen;
        return (cat.misSeleccionadas || 0) >= quota;
    }

    // Phase 6B: Selection Execution Methods
    get selectionGlobalProgressPercent(): number {
        const progress = this.selectionProgress;
        if (!progress || !Number.isFinite(progress.totalRequerido) || progress.totalRequerido <= 0 ||
            !Number.isFinite(progress.totalConfirmadas)) return 0;
        return Math.min(100, Math.max(0, Math.round(progress.totalConfirmadas / progress.totalRequerido * 100)));
    }

    async loadSelectionProgress(id?: string): Promise<void> {
        const procId = id || this.process?.id;
        if (!procId) return;
        try {
            this.selectionProgress = await this.session.getSelectionProgress(procId);
        } catch {
            this.selectionProgress = null;
        }
    }

    async loadMySelection(id?: string): Promise<void> {
        const procId = id || this.process?.id;
        if (!procId) return;
        try {
            this.mySelection = await this.session.getMySelection(procId);
        } catch {
            this.mySelection = null;
        }
    }


    async advanceToGeneral(): Promise<void> {
        if (this.busy || this.advancingToGeneral || !this.process) return;
        this.advancingToGeneral = true;
        this.busy = true;
        this.error = '';
        this.notice = '';
        const key = this.generateIdempotencyKey();
        try {
            await this.session.advanceToGeneral(this.process.id, key);
            this.notifySuccess(
                '¡Fase General Desbloqueada!',
                'Ha avanzado exitosamente a la selección de preguntas generales.'
            );
            await this.loadExpertData(this.process.id);
            this.bankCategoryFilter = '';
            await this.loadQuestionBank(true);
        } catch (e) {
            const errorMsg = preparationError(e);
            this.notifyError('Error al avanzar a preguntas generales', errorMsg);
        } finally {
            this.advancingToGeneral = false;
            this.busy = false;
        }
    }

    async reserveQuestion(q: PrepBankQuestion): Promise<void> {
        if (!this.process?.id || this.selectionActionPending) return;
        this.selectionActionPending = true;
        this.error = '';
        const opToken = ++this.activeSelectionOpToken;
        const selector = `#banco-preguntas-section [data-question-id="${q.id}"]`;
        const oldTop = this.captureElementViewportTop(selector);
        const bankSectionSelector = '#banco-preguntas-section';
        const oldBankTop = this.captureElementViewportTop(bankSectionSelector);
        try {
            await this.session.reserveQuestion(this.process.id, q.id);
            this.notifySuccess('Pregunta reservada', `Pregunta ${q.codigoOriginal} reservada exitosamente.`, 3000);
            if (this.selectedBankQuestion && this.selectedBankQuestion.id === q.id) {
                this.selectedBankQuestion.selectionState = 'RESERVED';
                this.selectedBankQuestion.isReservedByMe = true;
            }
            await Promise.all([
                this.loadQuestionBank(),
                this.loadSelectionProgress(this.process.id),
                this.loadMySelection(this.process.id),
                this.isExpertUser ? this.loadExpertData(this.process.id) : Promise.resolve()
            ]);
            if (this.isExpertUser && this.activeSelectionOpToken === opToken) {
                await this.restoreElementViewportTop(selector, oldTop, bankSectionSelector, oldBankTop);
            }
        } catch (e) {
            const msg = preparationError(e);
            this.notifyError('No se pudo reservar', msg, 6000);
        } finally {
            this.selectionActionPending = false;
        }
    }

    async releaseReservation(questionId: string, codigoOriginal?: string): Promise<void> {
        if (!this.process?.id || this.selectionActionPending) return;
        this.selectionActionPending = true;
        this.error = '';
        const opToken = ++this.activeSelectionOpToken;
        const selector = '#mis-preguntas-seleccion-section';
        const oldTop = this.captureElementViewportTop(selector);
        try {
            await this.session.releaseReservation(this.process.id, questionId);
            this.notifyInfo('Reserva liberada', `Reserva de la pregunta ${codigoOriginal || questionId} liberada exitosamente.`, 3000);
            if (this.selectedBankQuestion && this.selectedBankQuestion.id === questionId) {
                this.selectedBankQuestion.selectionState = 'AVAILABLE';
                this.selectedBankQuestion.isReservedByMe = false;
            }
            if (this.selectedReservedQuestion && this.selectedReservedQuestion.id === questionId) {
                this.closeReservedQuestionDetail();
            }
            await Promise.all([
                this.loadQuestionBank(),
                this.loadSelectionProgress(this.process.id),
                this.loadMySelection(this.process.id),
                this.isExpertUser ? this.loadExpertData(this.process.id) : Promise.resolve()
            ]);
            if (this.isExpertUser && this.activeSelectionOpToken === opToken) {
                await this.restoreElementViewportTop(selector, oldTop);
            }
        } catch (e) {
            const msg = preparationError(e);
            this.notifyError('No se pudo liberar', msg, 6000);
        } finally {
            this.selectionActionPending = false;
        }
    }

    async confirmReservation(questionId: string, codigoOriginal?: string): Promise<void> {
        if (!this.process?.id || this.selectionActionPending) return;
        this.selectionActionPending = true;
        this.error = '';
        const opToken = ++this.activeSelectionOpToken;
        const selector = '#mis-preguntas-seleccion-section';
        const oldTop = this.captureElementViewportTop(selector);
        try {
            await this.session.confirmReservation(this.process.id, questionId);
            this.notifySuccess('Pregunta confirmada', `Pregunta ${codigoOriginal || questionId} confirmada definitivamente para el examen.`, 3000);
            if (this.selectedBankQuestion && this.selectedBankQuestion.id === questionId) {
                this.selectedBankQuestion.selectionState = 'CONFIRMED';
                this.selectedBankQuestion.isConfirmedByMe = true;
                this.selectedBankQuestion.isReservedByMe = false;
            }
            if (this.selectedReservedQuestion && this.selectedReservedQuestion.id === questionId) {
                this.closeReservedQuestionDetail();
            }
            await Promise.all([
                this.loadQuestionBank(),
                this.loadSelectionProgress(this.process.id),
                this.loadMySelection(this.process.id),
                this.isExpertUser ? this.loadExpertData(this.process.id) : Promise.resolve()
            ]);
            if (this.isExpertUser && this.activeSelectionOpToken === opToken) {
                await this.restoreElementViewportTop(selector, oldTop);
            }
        } catch (e) {
            const msg = preparationError(e);
            this.notifyError('No se pudo confirmar', msg, 6000);
        } finally {
            this.selectionActionPending = false;
        }
    }

    // =========================================================================
    // Phase 7: Review, Observation, Resolution and Substitution Methods
    // =========================================================================

    async loadReviewData(id?: string): Promise<void> {
        const procId = id || this.process?.id;
        if (!procId) return;
        await Promise.all([
            this.loadReviewSummary(procId),
            this.loadReviewQuestions(procId),
            this.loadReviewReadiness(procId)
        ]);
    }

    async loadReviewSummary(id?: string): Promise<void> {
        const procId = id || this.process?.id;
        if (!procId) return;
        this.reviewSummaryLoading = true;
        try {
            this.reviewSummary = await this.session.getReviewSummary(procId);
        } catch {
            this.reviewSummary = null;
        } finally {
            this.reviewSummaryLoading = false;
        }
    }

    async loadReviewQuestions(id?: string): Promise<void> {
        const procId = id || this.process?.id;
        if (!procId) return;
        this.reviewQuestionsLoading = true;
        this.reviewQuestionsError = '';
        try {
            const query: { procesoCategoriaId?: string } = {};
            if (this.reviewCategoryFilter) {
                query.procesoCategoriaId = this.reviewCategoryFilter;
            }
            const res = await this.session.getReviewQuestions(procId, query);
            this.reviewQuestions = Array.isArray(res) ? res : ((res as any)?.items || []);
        } catch (e) {
            this.reviewQuestions = [];
            this.reviewQuestionsError = preparationError(e) || 'Error al cargar las preguntas en revisión.';
        } finally {
            this.reviewQuestionsLoading = false;
        }
    }

    async loadReviewReadiness(id?: string): Promise<void> {
        const procId = id || this.process?.id;
        if (!procId) return;
        this.reviewReadinessLoading = true;
        try {
            this.reviewReadiness = await this.session.getReviewReadiness(procId);
        } catch {
            this.reviewReadiness = null;
        } finally {
            this.reviewReadinessLoading = false;
        }
    }

    async openReviewQuestionModal(q: PrepReviewQuestionItem): Promise<void> {
        if (!this.process?.id) return;
        if (this.showSubstitutionModal) {
            this.showSubstitutionModal = false;
        }
        this.selectedReviewQuestion = q;
        this.selectedReviewQuestionDetail = null;
        this.reviewQuestionDetailError = '';
        this.showReviewQuestionModal = true;
        this.reviewQuestionDetailLoading = true;
        this.newObservationMotivo = '';
        this.resolvingObservationId = null;
        this.observationResolutionMotivo = '';
        if (this.error === 'El recurso solicitado no fue encontrado.' || this.error.includes('detalle') || this.error.includes('reemplazo')) {
            this.error = '';
        }
        try {
            this.selectedReviewQuestionDetail = await this.session.getReviewQuestionDetail(this.process.id, q.id);
        } catch (e) {
            this.reviewQuestionDetailError = 'No se pudo cargar el detalle de la pregunta.';
        } finally {
            this.reviewQuestionDetailLoading = false;
        }
    }

    closeReviewQuestionModal(): void {
        this.showReviewQuestionModal = false;
        this.selectedReviewQuestion = null;
        this.selectedReviewQuestionDetail = null;
        this.reviewQuestionDetailLoading = false;
        this.reviewQuestionDetailError = '';
        this.resolvingObservationId = null;
        this.observationResolutionMotivo = '';
        this.newObservationMotivo = '';
        this.revealedAnswer = null;
    }

    async submitReviewObservation(): Promise<void> {
        if (!this.process?.id || !this.selectedReviewQuestion || this.creatingObservation) return;
        const motivo = this.newObservationMotivo.trim();
        if (!motivo) return;
        this.creatingObservation = true;
        this.error = '';
        this.notice = '';
        try {
            const obs = await this.session.createReviewObservation(this.process.id, this.selectedReviewQuestion.id, motivo);
            this.notice = `Observación técnica registrada exitosamente (#${obs.id.slice(0, 8)}).`;
            this.newObservationMotivo = '';
            if (this.selectedReviewQuestionDetail) {
                this.selectedReviewQuestionDetail.observaciones.unshift(obs);
            }
            await Promise.all([
                this.loadReviewSummary(this.process.id),
                this.loadReviewQuestions(this.process.id),
                this.loadReviewReadiness(this.process.id)
            ]);
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.creatingObservation = false;
        }
    }

    startResolveObservation(obs: PrepReviewObservation, type: 'SUBSANADA' | 'RECHAZADA'): void {
        this.resolvingObservationId = obs.id;
        this.observationResolutionType = type;
        this.observationResolutionMotivo = '';
    }

    cancelResolveObservation(): void {
        this.resolvingObservationId = null;
        this.observationResolutionType = null;
        this.observationResolutionMotivo = '';
    }

    async submitResolveObservation(): Promise<void> {
        if (!this.process?.id || !this.resolvingObservationId || !this.observationResolutionType || this.resolvingObservation) return;
        const resolucionMotivo = this.observationResolutionMotivo.trim();
        if (!resolucionMotivo) return;
        this.resolvingObservation = true;
        this.error = '';
        this.notice = '';
        try {
            const updated = await this.session.resolveReviewObservation(this.process.id, this.resolvingObservationId, {
                resolucion: this.observationResolutionType,
                resolucionMotivo
            });
            this.notice = `Observación ${this.observationResolutionType.toLowerCase()} con éxito.`;
            if (this.selectedReviewQuestionDetail) {
                const idx = this.selectedReviewQuestionDetail.observaciones.findIndex(o => o.id === updated.id);
                if (idx !== -1) {
                    this.selectedReviewQuestionDetail.observaciones[idx] = updated;
                }
            }
            this.cancelResolveObservation();
            await Promise.all([
                this.loadReviewSummary(this.process.id),
                this.loadReviewQuestions(this.process.id),
                this.loadReviewReadiness(this.process.id)
            ]);
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.resolvingObservation = false;
        }
    }

    async openSubstitutionModal(q: PrepReviewQuestionItem, linkedObs?: PrepReviewObservation): Promise<void> {
        if (!this.process?.id) return;
        if (this.showReviewQuestionModal) {
            this.showReviewQuestionModal = false;
        }
        this.substitutionTargetQuestion = q;
        this.substitutionLinkedObservation = linkedObs || null;
        this.selectedReplacementQuestionId = '';
        this.substitutionMotivo = linkedObs ? `Sustitución por observación: ${linkedObs.motivo}` : '';
        this.substitutionError = '';
        this.showSubstitutionModal = true;
        this.replacementCandidates = [];
        this.replacementCandidatesLoading = true;
        if (this.error === 'El recurso solicitado no fue encontrado.' || this.error.includes('detalle') || this.error.includes('reemplazo')) {
            this.error = '';
        }
        try {
            const res = await this.session.getReplacementCandidates(this.process.id, q.procesoCategoriaId);
            this.replacementCandidates = Array.isArray(res) ? res : ((res as any)?.candidatos || []);
        } catch (e) {
            this.substitutionError = 'No se pudieron cargar las preguntas disponibles para reemplazo.';
        } finally {
            this.replacementCandidatesLoading = false;
        }
    }

    closeSubstitutionModal(): void {
        this.showSubstitutionModal = false;
        this.substitutionTargetQuestion = null;
        this.substitutionLinkedObservation = null;
        this.selectedReplacementQuestionId = '';
        this.substitutionMotivo = '';
        this.replacementCandidates = [];
        this.replacementCandidatesLoading = false;
        this.substitutionError = '';
    }

    async submitSubstitution(): Promise<void> {
        if (!this.process?.id || !this.substitutionTargetQuestion || !this.selectedReplacementQuestionId || this.substitutingQuestion) return;
        const motivo = this.substitutionMotivo.trim();
        if (!motivo) return;
        this.substitutingQuestion = true;
        this.error = '';
        this.notice = '';
        try {
            await this.session.substituteQuestion(this.process.id, {
                preguntaDescartadaId: this.substitutionTargetQuestion.id,
                preguntaReemplazoId: this.selectedReplacementQuestionId,
                observacionId: this.substitutionLinkedObservation?.id,
                motivo
            });
            this.notice = `Pregunta ${this.substitutionTargetQuestion.codigoOriginal} sustituida exitosamente por reemplazo del banco.`;
            this.closeSubstitutionModal();
            if (this.showReviewQuestionModal) {
                this.closeReviewQuestionModal();
            }
            await Promise.all([
                this.loadReviewData(this.process.id),
                this.loadQuestionBank()
            ]);
        } catch (e) {
            this.error = preparationError(e);
            this.substitutionError = preparationError(e);
        } finally {
            this.substitutingQuestion = false;
        }
    }

    // Phase 8: Formal Closure, Exam Generation & Traceability Actions
    async closeProcess(): Promise<void> {
        if (!this.process?.id || this.closingProcess) return;
        this.closingProcess = true;
        this.error = '';
        this.notice = '';
        try {
            const updated = await this.session.closeProcess(this.process.id, this.process.revision);
            this.process.estado = updated.estado as any;
            this.process.revision = updated.rowVersion;
            this.notice = 'Proceso cerrado formalmente con éxito. Listo para la generación del examen definitivo.';
            await this.load();
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.closingProcess = false;
        }
    }

    async generateExam(): Promise<void> {
        if (!this.process?.id || this.generatingExam) return;
        this.generatingExam = true;
        this.error = '';
        this.notice = '';
        try {
            this.generationSummary = await this.session.generateExam(this.process.id, this.process.revision);
            this.notice = `Examen definitivo generado y sellado con éxito (${this.generationSummary.totalPreguntas} preguntas numeradas 1..N).`;
            await this.load();
        } catch (e) {
            this.error = preparationError(e);
        } finally {
            this.generatingExam = false;
        }
    }

    async loadGenerationSummary(id?: string): Promise<void> {
        const procId = id || this.process?.id;
        if (!procId) return;
        this.generationSummaryLoading = true;
        try {
            this.generationSummary = await this.session.getExamGenerationSummary(procId);
        } catch {
            this.generationSummary = null;
        } finally {
            this.generationSummaryLoading = false;
        }
    }

    async loadTraceability(id?: string, resetOffset = false): Promise<void> {
        const procId = id || this.process?.id;
        if (!procId) return;
        this.traceabilityLoading = true;
        if (resetOffset) {
            this.traceabilityOffset = 0;
        }
        try {
            const query: PrepTraceabilityQuery = {
                categoriaId: this.traceabilityCatFilter || undefined,
                universidadId: this.traceabilityUniFilter || undefined,
                search: this.traceabilitySearch.trim() || undefined
            };
            const res = await this.session.getTraceabilityMap(procId, query);
            this.traceabilityItems = res.data || [];
            this.traceabilityTotal = res.total || 0;
        } catch {
            this.traceabilityItems = [];
            this.traceabilityTotal = 0;
        } finally {
            this.traceabilityLoading = false;
        }
    }

    onTraceabilityFilterChange(): void {
        void this.loadTraceability(this.process?.id, true);
    }

    onTraceabilityPageChange(newOffset: number): void {
        this.traceabilityOffset = newOffset;
        void this.loadTraceability(this.process?.id, false);
    }

    async viewQuestionLineage(numeroFinal: number): Promise<void> {
        if (!this.process?.id) return;
        const request = ++this.lineageRequest;
        if (!this.lineageModalOpen) {
            this.lineagePreviousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            this.lineagePreviousOverflow = document.body.style.overflow;
            document.body.style.overflow = 'hidden';
        }
        this.lineageNumber = numeroFinal;
        this.lineageError = '';
        this.lineageLoading = true;
        this.lineageModalOpen = true;
        this.selectedQuestionLineage = null;
        try {
            const lineage = await this.session.getQuestionLineage(this.process.id, numeroFinal);
            if (request === this.lineageRequest) this.selectedQuestionLineage = lineage;
        } catch (e) {
            if (request === this.lineageRequest) this.lineageError = 'No se pudo cargar el linaje de esta pregunta.';
        } finally {
            if (request === this.lineageRequest) this.lineageLoading = false;
        }
    }

    closeLineageModal(): void {
        ++this.lineageRequest;
        this.lineageModalOpen = false;
        this.selectedQuestionLineage = null;
        this.lineageLoading = false;
        this.lineageError = '';
        this.lineageNumber = null;
        if (this.lineagePreviousOverflow !== null) {
            document.body.style.overflow = this.lineagePreviousOverflow;
            this.lineagePreviousOverflow = null;
        }
        this.lineagePreviousFocus?.focus({ preventScroll: true });
        this.lineagePreviousFocus = null;
    }

    downloadingAnswerTemplate = false;

    get canDownloadAnswerTemplate(): boolean {
        return this.session.administrative && this.process?.modo === 'A' && this.process.estado === 'GENERADO';
    }

    async downloadAnswerKeyTemplate(): Promise<void> {
        if (!this.canDownloadAnswerTemplate || !this.process || this.downloadingAnswerTemplate) return;
        this.downloadingAnswerTemplate = true;
        try {
            const blob = await this.session.downloadAnswerKeyTemplate(this.process.id);
            if (!blob.size || blob.type !== 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') throw new Error('Invalid workbook');
            const signature = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
            if (signature[0] !== 0x50 || signature[1] !== 0x4b || signature[2] !== 3 || signature[3] !== 4) throw new Error('Invalid workbook');
            const url = URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            try {
                anchor.href = url;
                anchor.download = `plantilla-clave-respuestas-${this.process.anio}.xlsx`;
                document.body.appendChild(anchor);
                anchor.click();
            } finally {
                anchor.remove();
                URL.revokeObjectURL(url);
            }
            this.notifySuccess('Descarga completada', 'Plantilla para elaboración de clave descargada correctamente.', 3000);
        } catch {
            this.notify('error', 'Error de descarga', 'No se pudo descargar la plantilla para elaboración de clave. Inténtelo nuevamente.', 3000);
        } finally {
            this.downloadingAnswerTemplate = false;
        }
    }

    async exportTraceability(): Promise<void> {
        if (!this.process?.id || this.downloadingTraceabilityXlsx) return;
        this.downloadingTraceabilityXlsx = true;
        this.error = '';
        this.notice = '';
        try {
            const blob = await this.session.downloadTraceabilityXlsx(this.process.id);
            if (!blob.size || blob.type !== 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') throw new Error('Invalid workbook');
            const signature = new Uint8Array(await blob.slice(0, 4).arrayBuffer());
            if (signature[0] !== 0x50 || signature[1] !== 0x4b || signature[2] !== 3 || signature[3] !== 4) throw new Error('Invalid workbook');
            const url = window.URL.createObjectURL(blob);
            const anchor = document.createElement('a');
            try {
                anchor.href = url;
                anchor.download = `trazabilidad-examen-${this.process.anio || 'oficial'}.xlsx`;
                document.body.appendChild(anchor);
                anchor.click();
            } finally {
                anchor.remove();
                window.URL.revokeObjectURL(url);
            }
            this.notifySuccess('Descarga completada', 'Reporte oficial de trazabilidad descargado correctamente.', 3000);
        } catch (e) {
            this.notify('error', 'Error de descarga', 'No se pudo descargar el reporte oficial de trazabilidad. Inténtelo nuevamente.', 3000);
        } finally {
            this.downloadingTraceabilityXlsx = false;
        }
    }

    get generatedNumberRange(): { inicio: number; fin: number } | null {
        const ranges = this.generationSummary?.categorias.map(cat => cat.rangoNumeros) || [];
        if (!ranges.length) return null;
        return { inicio: Math.min(...ranges.map(range => range.inicio)), fin: Math.max(...ranges.map(range => range.fin)) };
    }

    async downloadExamDocument(): Promise<void> {
        if (!this.process?.id || this.downloadingDocument) return;
        this.downloadingDocument = true;
        this.error = '';
        this.notice = '';
        try {
            const blob = await this.session.downloadExamDocument(this.process.id);
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `cuadernillo-examen-${this.process.anio || 'oficial'}.pdf`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
            this.notifySuccess('Descarga completada', 'Cuadernillo de examen descargado correctamente en formato PDF.', 3000);
        } catch (e: any) {
            this.error = preparationError(e);
        } finally {
            this.downloadingDocument = false;
        }
    }

    async downloadExamWord(): Promise<void> {
        if (!this.process?.id || this.downloadingWord) return;
        this.downloadingWord = true;
        this.error = '';
        this.notice = '';
        try {
            const blob = await this.session.downloadExamWord(this.process.id);
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `cuadernillo-examen-${this.process.anio || 'oficial'}.docx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
            this.notifySuccess('Descarga completada', 'Cuadernillo de examen descargado correctamente en formato Word.', 3000);
        } catch (e) {
            this.error = 'No se pudo descargar el cuadernillo en formato Word. ' + preparationError(e);
        } finally {
            this.downloadingWord = false;
        }
    }

    async downloadExamAnswerKey(): Promise<void> {
        if (!this.process?.id || this.downloadingAnswerKey) return;
        this.downloadingAnswerKey = true;
        this.error = '';
        try {
            const blob = await this.session.downloadExamAnswerKey(this.process.id);
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `clave-respuestas-${this.process.id}.pdf`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
            this.notice = 'Clave oficial de respuestas descargada correctamente en formato PDF.';
        } catch (e: any) {
            this.error = preparationError(e);
        } finally {
            this.downloadingAnswerKey = false;
        }
    }

    async loadModeBReadiness(id?: string): Promise<void> {
        const procId = id || this.process?.id;
        if (!procId || this.process?.modo !== 'B') return;
        this.modeBLoading = true;
        try {
            this.modeBReadiness = await this.session.getModeBReadiness(procId);
        } catch {
            this.modeBReadiness = null;
        } finally {
            this.modeBLoading = false;
        }
    }

    async revealProtectedAnswer(versionId: string): Promise<void> {
        if (!this.process?.id || this.revealingAnswer) return;
        this.revealingAnswer = true;
        this.error = '';
        try {
            this.revealedAnswer = await this.session.revealProtectedAnswer(this.process.id, versionId);
        } catch (e: any) {
            this.error = preparationError(e);
        } finally {
            this.revealingAnswer = false;
        }
    }

    closeRevealedAnswer(): void {
        this.revealedAnswer = null;
    }
}
