import { Injectable } from '@angular/core';
import { HttpBackend, HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Router } from '@angular/router';
import { BehaviorSubject, firstValueFrom } from 'rxjs';
import { environment } from '@env';
import { EnvLabel } from '@core/enums/environment.enum';
import { PreparacionHttpInterceptor } from './preparacion-http.interceptor';

export * from './models/preparacion.models';
import {
  PrepProfile, PrepUser, PrepUniversity, PrepContent, PrepVersion, PrepVersionSummary, PrepCategory, PrepProcess, PrepProcessDetail, PrepProcessCategory, PrepProcessUniversity, PrepProcessContent, PrepResponsibleDesignation, PrepDeclarationAcceptance, PrepUniversityCompliance, PrepUploadBatch, PrepUploadValidationError, PrepCorrectionRequest, PrepDashboardSummary, PrepDashboardCategory, PrepDashboardUniversity, PrepDashboardMatrix, PrepDashboardMatrixCell, PrepDashboardActivity, PrepUniversityMyProgress, PrepBankAlternative, PrepBankCategorySummary, PrepBankQuestion, PrepBankPagination, PrepBankResumen, PrepBankListResult, PrepBankQueryParams, ProcessExpertCategoryDto, ProcessExpertDto, AvailableExpertDto, SelectionCategoryConfigDto, ProcessSelectionConfigDto, PrepReadinessCheck, PrepProcessReadiness, PrepSelectionReadiness, AvailableDeclarationVersion, ExpertMyAssignmentCategoryDto, ExpertMyAssignmentsDto, ProcessQuestionSelectionDto, SelectionProgressCategoryDto, SelectionProgressDto, MySelectedQuestionItemDto, MySelectionDto, PrepReviewCategorySummary, PrepReviewSummary, PrepReviewQuestionItem, PrepReviewAlternative, PrepReviewObservation, PrepReviewQuestionDetail, PrepReplacementCandidate, PrepReviewReadiness, PrepReviewQuestionsQuery, SessionState,
  PrepGenerationCategorySummary, PrepExamGenerationSummary, PrepTraceabilityItem, PrepQuestionLineage, PrepTraceabilityQuery,
  PrepModeBReadiness, PrepModeBCategoryReadiness, PrepProtectedAnswerReveal,
  PrepAuditEventItem, PrepAuditFilter, PrepAuditQueryResult
} from './models/preparacion.models';

export interface PrepCompletionModalState {
    phase: 'SPINNER' | 'SUCCESS';
    recibidas?: number;
    esperadas?: number;
    message?: string;
    countdown: number;
}

@Injectable()
export class PreparacionSessionService {
    readonly profile = new BehaviorSubject<PrepProfile | null>(null);
    state: SessionState = 'UNKNOWN';
    closedNotice = '';
    closedIsCompleted = false;
    completionModalState: PrepCompletionModalState | null = null;
    private completionTimer?: any;
    private completionCountdownInterval?: any;
    private readonly http: HttpClient;
    private get apiBase(): string {
        if (typeof window !== 'undefined' && window.location?.hostname) {
            const host = window.location.hostname;
            if (host === 'appsqa.essalud.gob.pe') {
                return 'https://appsqa.essalud.gob.pe/examen-internado-medico-service/api/preparacion/v1';
            }
            if (host === 'apps.essalud.gob.pe') {
                return 'https://apps.essalud.gob.pe/examen-internado-medico-service/api/preparacion/v1';
            }
        }
        if (environment.production || environment.label === EnvLabel.QA) {
            const api = (environment.apiUrlEvaluacion || '').replace(/\/+$/, '');
            if (api) return `${api}/api/preparacion/v1`;
        }
        return '/api/preparacion/v1';
    }
    constructor(backend: HttpBackend, private readonly router: Router) {
        // Dedicated client: no legacy JWT, storage or global identity interceptors.
        const interceptor = new PreparacionHttpInterceptor();
        this.http = new HttpClient({ handle: request => interceptor.intercept(request, backend) });
        if (typeof window !== 'undefined') {
            window.setInterval(() => {
                if (this.state === 'NORMAL' && this.profile.value?.rol === 'UNIVERSIDAD') {
                    void this.refresh().catch(() => { /* El siguiente intento volverá a consultar el estado. */ });
                }
            }, 10000);
        }
    }
    async request<T>(
        method: string,
        path: string,
        body?: unknown,
        revision?: string,
        redirectOnAuthFailure = true,
        extraHeaders?: Record<string, string>,
    ): Promise<T> {
        try {
            let headers = new HttpHeaders();
            if (revision) headers = headers.set('If-Match', '"' + revision + '"');
            if (extraHeaders) {
                for (const [k, v] of Object.entries(extraHeaders)) {
                    headers = headers.set(k, v);
                }
            }
            const response = await firstValueFrom(this.http.request<{ data: T }>(method, this.apiBase + path, {
                body, withCredentials: true,
                headers: headers.keys().length > 0 ? headers : undefined,
            }));
            return response?.data;

        } catch (error) {
            if (error instanceof HttpErrorResponse) {
                if (error.error?.error?.code === 'UNIVERSITY_ACCESS_CLOSED') {
                    const closure = error.error?.error?.details;
                    const isCompleted = closure?.motivo === 'ENTREGA_COMPLETA' ||
                        Boolean(error.error?.error?.message?.includes('entrega de preguntas ha concluido'));
                    this.closedNotice = error.error.error.message || 'La recepción de preguntas ha finalizado. Su acceso ha sido cerrado.';
                    this.closedIsCompleted = isCompleted;
                    this.clear();
                    if (path !== '/auth/sessions') {
                        if (isCompleted) {
                            this.startCompletionModal(closure?.recibidas, closure?.esperadas, this.closedNotice);
                        } else if (redirectOnAuthFailure) {
                            void this.router.navigateByUrl('/preparacion/login');
                        }
                    }
                }
                const wrongCurrentPassword = path === '/auth/password-change' && error.error?.error?.code === 'INVALID_CREDENTIALS';
                if (error.status === 401 && path !== '/auth/sessions' && !wrongCurrentPassword) {
                    this.clear();
                    if (redirectOnAuthFailure) void this.router.navigateByUrl('/preparacion/login');
                } else if (error.status === 403 && error.error?.error?.code === 'PASSWORD_CHANGE_REQUIRED') {
                    this.profile.next(null); this.state = 'CAMBIO_PASSWORD';
                    if (redirectOnAuthFailure) void this.router.navigateByUrl('/preparacion/password-change');
                }
            }
            throw error;
        }
    }
    async refresh(): Promise<SessionState> {
        try {
            const profile = await this.request<PrepProfile>('GET', '/auth/me', undefined, undefined, false);
            this.state = 'NORMAL';
            this.profile.next(profile);
        } catch (error) {
            if (!(error instanceof HttpErrorResponse) || ![401, 403].includes(error.status)) throw error;
            if (this.state !== 'CAMBIO_PASSWORD') this.clear();
        }
        return this.state;
    }
    async login(dni: string, password: string): Promise<void> {
        this.closedNotice = '';
        this.closedIsCompleted = false;
        this.clear();
        const result = await this.request<{ mustChangePassword: boolean }>('POST', '/auth/sessions', { dni, password });
        if (result.mustChangePassword) this.state = 'CAMBIO_PASSWORD';
        else await this.refresh();
        const target = this.profile.value?.rol === 'EXPERTO' || this.profile.value?.rol === 'UNIVERSIDAD' ? '/preparacion/processes' : '/preparacion/profile';
        await this.router.navigateByUrl(this.state === 'CAMBIO_PASSWORD' ? '/preparacion/password-change' : target);
    }
    async change(actual: string, nueva: string): Promise<void> {
        await this.request('POST', '/auth/password-change', { actual, nueva });
        this.clear(); await this.router.navigateByUrl('/preparacion/login');
    }
    async logout(): Promise<void> {
        await this.request('DELETE', '/auth/session');
        this.clear(); await this.router.navigateByUrl('/preparacion/login');
    }
    async getMyUniversityId(): Promise<string | null> {
        if (!this.profile.value?.id) return null;
        try {
            const user = await this.request<PrepUser>('GET', '/users/' + this.profile.value.id, undefined, undefined, false);
            return user?.universidadId ?? null;
        } catch {
            return null;
        }
    }
    async uploadQuestionBatch(procesoId: string, file: File, categoriaIdOrKey?: string, idempotencyKey?: string): Promise<PrepUploadBatch> {
        let categoriaId: string | undefined;
        let actualKey: string | undefined;

        if (idempotencyKey !== undefined) {
            categoriaId = categoriaIdOrKey;
            actualKey = idempotencyKey;
        } else {
            actualKey = categoriaIdOrKey;
            categoriaId = undefined;
        }

        const formData = new FormData();
        formData.append('file', file, file.name);
        let headers = new HttpHeaders();
        if (actualKey) {
            headers = headers.set('Idempotency-Key', actualKey);
        }
        const endpoint = categoriaId
            ? this.apiBase + '/processes/' + encodeURIComponent(procesoId) + '/my-university/categories/' + encodeURIComponent(categoriaId) + '/uploads'
            : this.apiBase + '/processes/' + encodeURIComponent(procesoId) + '/my-university/uploads';
        try {
            const response = await firstValueFrom(
                this.http.post<{ data: PrepUploadBatch }>(
                    endpoint,
                    formData,
                    {
                        withCredentials: true,
                        headers: headers.keys().length > 0 ? headers : undefined,
                    }
                )
            );
            return response.data;
        } catch (error) {
            if (error instanceof HttpErrorResponse && error.status === 401) {
                this.clear();
                void this.router.navigateByUrl('/preparacion/login');
            }
            throw error;
        }
    }


    async declareEmptyCategory(procesoId: string, categoriaId: string): Promise<PrepUploadBatch> {
        const endpoint = this.apiBase + '/processes/' + encodeURIComponent(procesoId) + '/my-university/categories/' + encodeURIComponent(categoriaId) + '/declare-empty';
        try {
            const response = await firstValueFrom(
                this.http.post<{ data: PrepUploadBatch }>(
                    endpoint,
                    {},
                    { withCredentials: true }
                )
            );
            return response.data;
        } catch (error) {
            if (error instanceof HttpErrorResponse && error.status === 401) {
                this.clear();
                void this.router.navigateByUrl('/preparacion/login');
            }
            throw error;
        }
    }

    async downloadProcessTemplate(procesoId: string, categoriaId?: string): Promise<Blob> {
        const endpoint = categoriaId
            ? this.apiBase + '/processes/' + encodeURIComponent(procesoId) + '/categories/' + encodeURIComponent(categoriaId) + '/template'
            : this.apiBase + '/processes/' + encodeURIComponent(procesoId) + '/template';
        try {
            const blob = await firstValueFrom(
                this.http.get(
                    endpoint,
                    { responseType: 'blob', withCredentials: true }
                )
            );
            return blob;
        } catch (error) {
            if (error instanceof HttpErrorResponse && error.status === 401) {
                this.clear();
                void this.router.navigateByUrl('/preparacion/login');
            }
            throw error;
        }
    }

    async getProcessUploads(procesoId: string, universidadId?: string): Promise<PrepUploadBatch[]> {
        const query = universidadId ? '?universidadId=' + encodeURIComponent(universidadId) : '';
        const res = await this.request<PrepUploadBatch[]>('GET', '/processes/' + encodeURIComponent(procesoId) + '/uploads' + query);
        return res || [];
    }

    async getProcessUploadDetail(procesoId: string, loteId: string): Promise<PrepUploadBatch> {
        return this.request<PrepUploadBatch>('GET', '/processes/' + encodeURIComponent(procesoId) + '/uploads/' + encodeURIComponent(loteId));
    }

    async getCorrectionRequests(procesoId: string, universidadId?: string, estado?: string): Promise<PrepCorrectionRequest[]> {
        const params: string[] = [];
        if (universidadId) params.push('universidadId=' + encodeURIComponent(universidadId));
        if (estado) params.push('estado=' + encodeURIComponent(estado));
        const query = params.length ? '?' + params.join('&') : '';
        const res = await this.request<PrepCorrectionRequest[]>('GET', '/processes/' + encodeURIComponent(procesoId) + '/correction-requests' + query);
        return res || [];
    }

    async createCorrectionRequest(
        procesoId: string,
        inputOrMotivo: string | { motivo: string; procesoCategoriaId?: string; categoriaId?: string },
        idempotencyKey?: string
    ): Promise<PrepCorrectionRequest> {
        const body = typeof inputOrMotivo === 'string' ? { motivo: inputOrMotivo } : inputOrMotivo;
        return this.request<PrepCorrectionRequest>(
            'POST',
            '/processes/' + encodeURIComponent(procesoId) + '/my-university/correction-requests',
            body,
            undefined,
            true,
            idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
        );
    }

    async resolveCorrectionRequest(
        procesoId: string,
        reqId: string,
        decision: 'APROBAR' | 'RECHAZAR',
        respuestaMotivo?: string,
        idempotencyKey?: string,
    ): Promise<PrepCorrectionRequest> {
        return this.request<PrepCorrectionRequest>(
            'POST',
            '/processes/' + encodeURIComponent(procesoId) + '/correction-requests/' + encodeURIComponent(reqId) + '/resolution',
            { decision, respuestaMotivo },
            undefined,
            true,
            idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
        );
    }

    getDashboard(procesoId: string): Promise<PrepDashboardSummary> {
        return this.request<PrepDashboardSummary>('GET', '/processes/' + encodeURIComponent(procesoId) + '/dashboard');
    }

    getDashboardUniversities(procesoId: string): Promise<PrepDashboardUniversity[]> {
        return this.request<PrepDashboardUniversity[]>('GET', '/processes/' + encodeURIComponent(procesoId) + '/dashboard/universities');
    }

    getDashboardCategories(procesoId: string): Promise<PrepDashboardCategory[]> {
        return this.request<PrepDashboardCategory[]>('GET', '/processes/' + encodeURIComponent(procesoId) + '/dashboard/categories');
    }

    getDashboardMatrix(procesoId: string): Promise<PrepDashboardMatrix> {
        return this.request<PrepDashboardMatrix>('GET', '/processes/' + encodeURIComponent(procesoId) + '/dashboard/matrix');
    }

    getDashboardActivity(procesoId: string, limit = 50): Promise<PrepDashboardActivity[]> {
        return this.request<PrepDashboardActivity[]>('GET', '/processes/' + encodeURIComponent(procesoId) + '/dashboard/activity?limit=' + limit);
    }

    getMyProgress(procesoId: string): Promise<PrepUniversityMyProgress> {
        return this.request<PrepUniversityMyProgress>('GET', '/processes/' + encodeURIComponent(procesoId) + '/dashboard/my-progress');
    }

    getQuestionBank(procesoId: string, params?: PrepBankQueryParams): Promise<PrepBankListResult> {
        const queryParts: string[] = [];
        if (params?.limit !== undefined) queryParts.push('limit=' + encodeURIComponent(params.limit));
        if (params?.offset !== undefined) queryParts.push('offset=' + encodeURIComponent(params.offset));
        if (params?.cursor) queryParts.push('cursor=' + encodeURIComponent(params.cursor));
        if (params?.categoriaId) queryParts.push('categoriaId=' + encodeURIComponent(params.categoriaId));
        if (params?.universidadId) queryParts.push('universidadId=' + encodeURIComponent(params.universidadId));
        if (params?.selectionState) queryParts.push('selectionState=' + encodeURIComponent(params.selectionState));
        const queryStr = queryParts.length > 0 ? '?' + queryParts.join('&') : '';
        return this.request<PrepBankListResult>('GET', '/processes/' + encodeURIComponent(procesoId) + '/questions' + queryStr);
    }

    getQuestionDetail(procesoId: string, questionId: string): Promise<PrepBankQuestion> {
        return this.request<PrepBankQuestion>('GET', '/processes/' + encodeURIComponent(procesoId) + '/questions/' + encodeURIComponent(questionId));
    }

    async listAssignedExperts(procesoId: string): Promise<ProcessExpertDto[]> {
        const response = await this.request<{ items: ProcessExpertDto[] }>('GET', '/processes/' + encodeURIComponent(procesoId) + '/experts');
        return response.items;
    }

    async listAvailableExperts(procesoId: string): Promise<AvailableExpertDto[]> {
        const response = await this.request<{ items: AvailableExpertDto[] }>('GET', '/processes/' + encodeURIComponent(procesoId) + '/available-experts');
        return response.items;
    }

    assignExpert(procesoId: string, usuarioId: string): Promise<ProcessExpertDto> {
        return this.request<ProcessExpertDto>('POST', '/processes/' + encodeURIComponent(procesoId) + '/experts', { usuarioId });
    }

    replaceExpert(procesoId: string, expertId: string, usuarioId: string, revision: string): Promise<{ anteriorId: string; reemplazoId: string }> {
        return this.request<{ anteriorId: string; reemplazoId: string }>('PUT',
            '/processes/' + encodeURIComponent(procesoId) + '/experts/' + encodeURIComponent(expertId) + '/replace',
            { usuarioId }, revision);
    }

    updateExpertEnabled(procesoId: string, expertId: string, habilitado: boolean, revision: string, motivo?: string): Promise<ProcessExpertDto> {
        const body: { habilitado: boolean; motivo?: string } = { habilitado };
        if (motivo !== undefined) body.motivo = motivo;
        return this.request<ProcessExpertDto>('PUT', '/processes/' + encodeURIComponent(procesoId) + '/experts/' + encodeURIComponent(expertId) + '/enabled', body, revision);
    }

    unassignExpert(procesoId: string, expertId: string, revision: string): Promise<{ success: boolean }> {
        return this.request<{ success: boolean }>('DELETE', '/processes/' + encodeURIComponent(procesoId) + '/experts/' + encodeURIComponent(expertId), undefined, revision);
    }

    updateExpertCategories(procesoId: string, expertId: string, procesoCategoriaIds: string[], revision: string): Promise<ProcessExpertDto> {
        return this.request<ProcessExpertDto>('PUT', '/processes/' + encodeURIComponent(procesoId) + '/experts/' + encodeURIComponent(expertId) + '/categories', { procesoCategoriaIds }, revision);
    }

    getSelectionConfig(procesoId: string): Promise<ProcessSelectionConfigDto> {
        return this.request<ProcessSelectionConfigDto>('GET', '/processes/' + encodeURIComponent(procesoId) + '/selection-config');
    }


    async advanceToGeneral(procesoId: string, idempotencyKey?: string): Promise<{ avanzadoGeneralesAt: string; yaAvanzado: boolean }> {
        const endpoint = this.apiBase + '/processes/' + encodeURIComponent(procesoId) + '/my-assignments/advance-to-general';
        let headers = new HttpHeaders();
        if (idempotencyKey) {
            headers = headers.set('Idempotency-Key', idempotencyKey);
        }
        try {
            const response = await firstValueFrom(
                this.http.post<{ data: { avanzadoGeneralesAt: string; yaAvanzado: boolean } }>(
                    endpoint,
                    {},
                    { withCredentials: true, headers: headers.keys().length > 0 ? headers : undefined }
                )
            );
            return response.data;
        } catch (error) {
            if (error instanceof HttpErrorResponse && error.status === 401) {
                this.clear();
                void this.router.navigateByUrl('/preparacion/login');
            }
            throw error;
        }
    }
    getMyAssignments(procesoId: string): Promise<ExpertMyAssignmentsDto> {
        return this.request<ExpertMyAssignmentsDto>('GET', '/processes/' + encodeURIComponent(procesoId) + '/my-assignments');
    }

    reserveQuestion(procesoId: string, questionId: string, idempotencyKey?: string): Promise<ProcessQuestionSelectionDto> {
        return this.request<ProcessQuestionSelectionDto>(
            'POST',
            '/processes/' + encodeURIComponent(procesoId) + '/questions/' + encodeURIComponent(questionId) + '/reserve',
            undefined,
            undefined,
            true,
            idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
        );
    }

    releaseReservation(procesoId: string, questionId: string, idempotencyKey?: string): Promise<{ success: boolean }> {
        return this.request<{ success: boolean }>(
            'POST',
            '/processes/' + encodeURIComponent(procesoId) + '/questions/' + encodeURIComponent(questionId) + '/release',
            undefined,
            undefined,
            true,
            idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
        );
    }

    confirmReservation(procesoId: string, questionId: string, idempotencyKey?: string): Promise<ProcessQuestionSelectionDto> {
        return this.request<ProcessQuestionSelectionDto>(
            'POST',
            '/processes/' + encodeURIComponent(procesoId) + '/questions/' + encodeURIComponent(questionId) + '/confirm',
            undefined,
            undefined,
            true,
            idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined,
        );
    }

    getSelectionProgress(procesoId: string): Promise<SelectionProgressDto> {
        return this.request<SelectionProgressDto>('GET', '/processes/' + encodeURIComponent(procesoId) + '/selection-progress');
    }

    getMySelection(procesoId: string): Promise<MySelectionDto> {
        return this.request<MySelectionDto>('GET', '/processes/' + encodeURIComponent(procesoId) + '/my-selection');
    }

    getProcessReadiness(procesoId: string): Promise<PrepProcessReadiness> {
        return this.request<PrepProcessReadiness>('GET', '/processes/' + encodeURIComponent(procesoId) + '/readiness');
    }

    getProcessSelectionReadiness(procesoId: string): Promise<PrepSelectionReadiness> {
        return this.request<PrepSelectionReadiness>('GET', '/processes/' + encodeURIComponent(procesoId) + '/selection-readiness');
    }

    async listAvailableDeclarations(): Promise<AvailableDeclarationVersion[]> {
        try {
            const contentsRes = await this.request<{ items: PrepContent[] }>('GET', '/contents?tipo=DECLARACION&limit=50');
            const items = contentsRes?.items || [];
            const result: AvailableDeclarationVersion[] = [];
            for (const c of items) {
                try {
                    const vRes = await this.request<{ items: PrepVersionSummary[] }>('GET', '/contents/' + encodeURIComponent(c.id) + '/versions?limit=50');
                    for (const v of vRes?.items || []) {
                        result.push({
                            versionId: v.id,
                            contenidoId: c.id,
                            contenidoCodigo: c.codigo,
                            contenidoNombre: c.nombre,
                            numero: v.numero,
                            publicadaAt: v.publicadaAt,
                            textoDigest: v.textoDigest,
                        });
                    }
                } catch { /* continuar si no hay versiones */ }
            }
            return result;
        } catch {
            return [];
        }
    }

    getReviewSummary(procesoId: string): Promise<PrepReviewSummary> {
        return this.request<PrepReviewSummary>('GET', '/processes/' + encodeURIComponent(procesoId) + '/revision/resumen');
    }

    getReviewQuestions(procesoId: string, query?: { procesoCategoriaId?: string }): Promise<PrepReviewQuestionItem[]> {
        const params = new URLSearchParams();
        if (query?.procesoCategoriaId) params.set('procesoCategoriaId', query.procesoCategoriaId);
        const qs = params.toString() ? '?' + params.toString() : '';
        return this.request<PrepReviewQuestionItem[]>(
            'GET',
            '/processes/' + encodeURIComponent(procesoId) + '/revision/preguntas' + qs
        );
    }

    getReviewQuestionDetail(procesoId: string, questionId: string): Promise<PrepReviewQuestionDetail> {
        return this.request<PrepReviewQuestionDetail>(
            'GET',
            '/processes/' + encodeURIComponent(procesoId) + '/revision/preguntas/' + encodeURIComponent(questionId)
        );
    }

    createReviewObservation(procesoId: string, questionId: string, motivo: string, idempotencyKey?: string): Promise<PrepReviewObservation> {
        return this.request<PrepReviewObservation>(
            'POST',
            '/processes/' + encodeURIComponent(procesoId) + '/revision/preguntas/' + encodeURIComponent(questionId) + '/observaciones',
            { motivo },
            undefined,
            true,
            idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined
        );
    }

    resolveReviewObservation(procesoId: string, observacionId: string, dto: { resolucion: 'SUBSANADA' | 'DESCARTADA' | 'RECHAZADA'; resolucionMotivo: string }): Promise<PrepReviewObservation> {
        return this.request<PrepReviewObservation>(
            'PATCH',
            '/processes/' + encodeURIComponent(procesoId) + '/revision/observaciones/' + encodeURIComponent(observacionId),
            dto
        );
    }

    getReplacementCandidates(procesoId: string, procesoCategoriaId: string): Promise<PrepReplacementCandidate[]> {
        return this.request<PrepReplacementCandidate[]>(
            'GET',
            '/processes/' + encodeURIComponent(procesoId) + '/revision/categorias/' + encodeURIComponent(procesoCategoriaId) + '/reemplazos-candidatos'
        );
    }

    substituteQuestion(procesoId: string, dto: { preguntaDescartadaId?: string; preguntaOriginalId?: string; preguntaReemplazoId: string; observacionId?: string; motivo: string }, idempotencyKey?: string): Promise<{ sustitucion: any; observacionResuelta?: PrepReviewObservation }> {
        const payload = {
            preguntaDescartadaId: dto.preguntaDescartadaId || dto.preguntaOriginalId || '',
            preguntaReemplazoId: dto.preguntaReemplazoId,
            observacionId: dto.observacionId,
            motivo: dto.motivo
        };
        return this.request<{ sustitucion: any; observacionResuelta?: PrepReviewObservation }>(
            'POST',
            '/processes/' + encodeURIComponent(procesoId) + '/revision/sustituir',
            payload,
            undefined,
            true,
            idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : undefined
        );
    }

    getReviewReadiness(procesoId: string): Promise<PrepReviewReadiness> {
        return this.request<PrepReviewReadiness>('GET', '/processes/' + encodeURIComponent(procesoId) + '/revision/readiness');
    }

    closeProcess(procesoId: string, revision?: string): Promise<{ procesoId: string; estado: string; rowVersion: string }> {
        return this.request<{ procesoId: string; estado: string; rowVersion: string }>(
            'POST',
            '/processes/' + encodeURIComponent(procesoId) + '/close',
            {},
            revision
        );
    }

    generateExam(procesoId: string, revision?: string): Promise<PrepExamGenerationSummary> {
        return this.request<PrepExamGenerationSummary>(
            'POST',
            '/processes/' + encodeURIComponent(procesoId) + '/generate',
            {},
            revision
        );
    }

    getExamGenerationSummary(procesoId: string): Promise<PrepExamGenerationSummary> {
        return this.request<PrepExamGenerationSummary>(
            'GET',
            '/processes/' + encodeURIComponent(procesoId) + '/generation-summary'
        );
    }

    async getTraceabilityMap(procesoId: string, query?: PrepTraceabilityQuery): Promise<{ data: PrepTraceabilityItem[]; total: number }> {
        const params = new URLSearchParams();
        if (query?.categoriaId) params.set('categoriaId', query.categoriaId);
        if (query?.universidadId) params.set('universidadId', query.universidadId);
        if (query?.search) params.set('search', query.search);
        const qs = params.toString() ? '?' + params.toString() : '';
        const url = this.apiBase + '/processes/' + encodeURIComponent(procesoId) + '/traceability' + qs;
        try {
            const res = await firstValueFrom(
                this.http.get<{ data: PrepTraceabilityItem[]; total: number; meta?: any }>(url, { withCredentials: true })
            );
            return {
                data: res?.data || [],
                total: typeof res?.total === 'number' ? res.total : (res?.data?.length || 0)
            };
        } catch (e: any) {
            if (e instanceof HttpErrorResponse && e.status === 401) {
                this.clear();
                void this.router.navigateByUrl('/preparacion/login');
            }
            throw e;
        }
    }

    getQuestionLineage(procesoId: string, numeroFinal: number): Promise<PrepQuestionLineage> {
        return this.request<PrepQuestionLineage>(
            'GET',
            '/processes/' + encodeURIComponent(procesoId) + '/traceability/' + encodeURIComponent(String(numeroFinal))
        );
    }

    async downloadTraceabilityXlsx(procesoId: string): Promise<Blob> {
        const url = this.apiBase + '/processes/' + encodeURIComponent(procesoId) + '/traceability/export';
        try {
            const blob = await firstValueFrom(
                this.http.get(url, { responseType: 'blob', withCredentials: true })
            );
            return blob;
        } catch (e: any) {
            throw new Error(preparationError(e));
        }
    }

    async downloadAnswerKeyTemplate(procesoId: string): Promise<Blob> {
        return firstValueFrom(this.http.get(
            this.apiBase + '/processes/' + encodeURIComponent(procesoId) + '/traceability/answer-key-template',
            { responseType: 'blob', withCredentials: true }
        ));
    }

    getModeBReadiness(procesoId: string): Promise<PrepModeBReadiness> {
        return this.request<PrepModeBReadiness>(
            'GET',
            '/processes/' + encodeURIComponent(procesoId) + '/mode-b/readiness'
        );
    }

    revealProtectedAnswer(procesoId: string, versionId: string): Promise<PrepProtectedAnswerReveal> {
        return this.request<PrepProtectedAnswerReveal>(
            'GET',
            '/processes/' + encodeURIComponent(procesoId) + '/protected-answers/' + encodeURIComponent(versionId)
        );
    }

    async downloadExamDocument(procesoId: string): Promise<Blob> {
        const url = this.apiBase + '/processes/' + encodeURIComponent(procesoId) + '/exam/document';
        try {
            const blob = await firstValueFrom(
                this.http.get(url, { responseType: 'blob', withCredentials: true })
            );
            return blob;
        } catch (e: any) {
            throw new Error(preparationError(e));
        }
    }

    async downloadExamWord(procesoId: string): Promise<Blob> {
        const url = this.apiBase + '/processes/' + encodeURIComponent(procesoId) + '/exam/document/docx';
        try {
            const blob = await firstValueFrom(
                this.http.get(url, { responseType: 'blob', withCredentials: true })
            );
            return blob;
        } catch (e: any) {
            throw new Error(preparationError(e));
        }
    }

    async downloadExamAnswerKey(procesoId: string): Promise<Blob> {
        const url = this.apiBase + '/processes/' + encodeURIComponent(procesoId) + '/exam/answer-key';
        try {
            const blob = await firstValueFrom(
                this.http.get(url, { responseType: 'blob', withCredentials: true })
            );
            return blob;
        } catch (e: any) {
            throw new Error(preparationError(e));
        }
    }

    async getAuditEvents(filter?: PrepAuditFilter): Promise<PrepAuditQueryResult> {
        const params = new URLSearchParams();
        if (filter?.procesoId) params.set('procesoId', filter.procesoId);
        if (filter?.actorId) params.set('actorId', filter.actorId);
        if (filter?.rol) params.set('rol', filter.rol);
        if (filter?.accion) params.set('accion', filter.accion);
        if (filter?.resultado) params.set('resultado', filter.resultado);
        if (filter?.desde) params.set('desde', filter.desde);
        if (filter?.hasta) params.set('hasta', filter.hasta);
        if (filter?.requestId) params.set('requestId', filter.requestId);
        if (filter?.cursor) params.set('cursor', filter.cursor);
        if (filter?.limit !== undefined) params.set('limit', String(filter.limit));
        const qs = params.toString() ? '?' + params.toString() : '';
        // Audit pagination lives beside data, so preserve the complete envelope.
        try {
            return await firstValueFrom(this.http.get<PrepAuditQueryResult>(
                this.apiBase + '/audit' + qs, { withCredentials: true }
            ));
        } catch (error: unknown) {
            if (error instanceof HttpErrorResponse && error.status === 401) {
                this.clear();
                void this.router.navigateByUrl('/preparacion/login');
            }
            throw error;
        }
    }

    async getAuditActions(): Promise<string[]> {
        return this.request<string[]>('GET', '/audit/actions');
    }

    async downloadAuditExport(filter?: PrepAuditFilter): Promise<{ blob: Blob; totalExported: number; limitReached: boolean }> {
        const params = new URLSearchParams();
        if (filter?.procesoId) params.set('procesoId', filter.procesoId);
        if (filter?.actorId) params.set('actorId', filter.actorId);
        if (filter?.rol) params.set('rol', filter.rol);
        if (filter?.accion) params.set('accion', filter.accion);
        if (filter?.resultado) params.set('resultado', filter.resultado);
        if (filter?.desde) params.set('desde', filter.desde);
        if (filter?.hasta) params.set('hasta', filter.hasta);
        if (filter?.requestId) params.set('requestId', filter.requestId);
        const qs = params.toString() ? '?' + params.toString() : '';
        const url = this.apiBase + '/audit/export' + qs;
        try {
            const response = await firstValueFrom(
                this.http.get(url, {
                    responseType: 'blob',
                    observe: 'response',
                    withCredentials: true,
                })
            );
            const totalExportedHeader = response.headers.get('X-Total-Exported');
            const limitReachedHeader = response.headers.get('X-Limit-Reached');
            return {
                blob: response.body as Blob,
                totalExported: totalExportedHeader ? parseInt(totalExportedHeader, 10) : 0,
                limitReached: limitReachedHeader === 'true',
            };
        } catch (e: any) {
            throw new Error(preparationError(e));
        }
    }

    startCompletionModal(recibidas?: number, esperadas?: number, message?: string): void {
        this.clearCompletionTimers();
        this.completionModalState = {
            phase: 'SPINNER',
            recibidas,
            esperadas,
            message,
            countdown: 6
        };

        this.completionTimer = setTimeout(() => {
            if (!this.completionModalState) return;
            this.completionModalState.phase = 'SUCCESS';

            this.completionCountdownInterval = setInterval(() => {
                if (!this.completionModalState) {
                    this.clearCompletionTimers();
                    return;
                }
                this.completionModalState.countdown -= 1;
                if (this.completionModalState.countdown <= 0) {
                    this.finishCompletionModal();
                }
            }, 1000);
        }, 1800);
    }

    finishCompletionModal(): void {
        this.clearCompletionTimers();
        this.completionModalState = null;
        void this.router.navigateByUrl('/preparacion/login');
    }

    private clearCompletionTimers(): void {
        if (this.completionTimer) {
            clearTimeout(this.completionTimer);
            this.completionTimer = undefined;
        }
        if (this.completionCountdownInterval) {
            clearInterval(this.completionCountdownInterval);
            this.completionCountdownInterval = undefined;
        }
    }

    clear(): void { this.state = 'ANONYMOUS'; this.profile.next(null); }
    get administrative(): boolean { return ['SUPERADMIN', 'ADMIN'].includes(this.profile.value?.rol ?? ''); }
    get creatableRoles(): string[] {
        return this.profile.value?.rol === 'SUPERADMIN'
            ? ['ADMIN', 'UNIVERSIDAD', 'EXPERTO']
            : this.profile.value?.rol === 'ADMIN'
            ? ['UNIVERSIDAD', 'EXPERTO']
            : [];
    }
}

export function extractValidationErrors(error: unknown): PrepUploadValidationError[] {
    if (!(error instanceof HttpErrorResponse)) return [];
    const detalles = error.error?.error?.details?.errores;
    if (Array.isArray(detalles)) {
        return detalles.map((e: any) => ({
            fila: typeof e.fila === 'number' ? e.fila : undefined,
            campo: typeof e.campo === 'string' ? e.campo : undefined,
            codigoError: typeof e.codigoError === 'string' ? e.codigoError : 'ERROR',
            mensaje: typeof e.mensaje === 'string' ? e.mensaje : 'Error de validación'
        }));
    }
    return [];
}

export function preparationError(error: unknown): string {
    if (!(error instanceof HttpErrorResponse)) return 'No se pudo completar la operación. Inténtelo nuevamente.';
    if (error.status === 412) return 'Otra operación cambió este registro. Vuelva a consultar antes de guardar.';
    const code = error.error?.error?.code;
    const backendMessage = error.error?.error?.message;
    if (code === 'RATE_LIMITED') {
        return backendMessage || 'Ha superado el número máximo de intentos permitidos para este DNI. Por seguridad, su acceso ha sido bloqueado temporalmente.';
    }
    if (code === 'INVALID_CREDENTIALS') return 'Credenciales incorrectas. Revise los datos ingresados.';
    if (code === 'UNIVERSITY_ACCESS_CLOSED') return backendMessage || 'La recepción de preguntas ha finalizado. Su acceso ha sido cerrado.';
    if (code === 'UNIVERSITY_REQUIRED') return 'Debe seleccionar una universidad para el rol UNIVERSIDAD.';
    if (code === 'UNIVERSITY_NOT_FOUND') return 'La universidad seleccionada no existe.';
    if (code === 'UNIVERSITY_DISABLED') return 'La universidad seleccionada está deshabilitada.';
    if (code === 'INVALID_TEXT') return 'El texto ingresado contiene HTML ejecutable o caracteres no permitidos.';
    if (code === 'DUPLICATE_UNIVERSITY') return 'El código de universidad ya existe.';
    if (code === 'DUPLICATE_CONTENT') return 'El código de contenido ya existe.';
    if (code === 'DUPLICATE_USER') return 'El usuario con ese DNI ya existe.';
    if (code === 'DUPLICATE_CATEGORY') return 'El código de categoría ya existe.';
    if (code === 'DUPLICATE_PROCESS_YEAR') return 'Ya existe un proceso para el año especificado.';
    if (code === 'CONFIG_FROZEN') return 'La configuración del proceso solo puede modificarse durante la etapa de configuración inicial.';
    if (code === 'STAGE_FROZEN') return 'La etapa está congelada o no admite cambios en este estado.';
    if (code === 'STAGE_CLOSED') return 'La etapa no está abierta actualmente.';
    if (code === 'STAGE_NOT_ACTIVE') return 'La etapa requerida no está activa en este momento.';
    if (code === 'RESPONSIBLE_REQUIRED') return 'Solo el responsable oficial activo puede firmar la Declaración Jurada.';
    if (code === 'NO_RESPONSIBLE_DESIGNATED') return 'No se ha designado un responsable oficial para su universidad en este proceso.';
    if (code === 'DECLARATION_NOT_BOUND' || code === 'CONTENT_NOT_BOUND') return 'No se ha fijado una Declaración Jurada para este proceso.';
    if (code === 'VERSION_MISMATCH') return 'La versión especificada no coincide con la versión fijada en el proceso.';
    if (code === 'DIGEST_MISMATCH') return 'El digest del documento no coincide con el registrado. El contenido pudo haber cambiado.';
    if (code === 'ALREADY_ACCEPTED') return 'La Declaración Jurada ya fue aceptada para este proceso.';
    if (code === 'ACCEPTANCE_REQUIRED') return 'Debe confirmar expresamente la aceptación de la Declaración Jurada.';
    if (code === 'TARGET_NOT_ELIGIBLE') return 'El usuario debe pertenecer a su misma universidad con rol UNIVERSIDAD.';
    if (code === 'TARGET_DISABLED') return 'El usuario seleccionado está deshabilitado.';
    if (code === 'INVALID_TRANSITION') return 'La transición de estado solicitada no es válida para el estado actual.';
    if (code === 'PRECONDITION_FAILED' || code === 'PRECONDITIONS_FAILED') return 'No se cumplen las condiciones previas requeridas para cambiar de estado.';
    if (code === 'QUOTA_SUM_MISMATCH') return 'La suma de cuotas de categorías debe ser igual al total de preguntas del examen.';
    if (code === 'REVISION_REQUIRED') return 'Se requiere el encabezado de revisión (If-Match) para esta operación.';
    if (code === 'VERSION_NOT_FOUND') return 'La versión de contenido no fue encontrada.';
    if (code === 'TYPE_MISMATCH') return 'El tipo de contenido no coincide con el solicitado.';
    if (code === 'CONTENT_DISABLED') return 'El contenido seleccionado está deshabilitado.';
    if (code === 'MODE_B_NOT_ENABLED') return 'La recepción de preguntas en Modo B no se encuentra habilitada hasta Fase 9.';
    if (code === 'FILE_TOO_LARGE') return 'El archivo excede el tamaño máximo permitido de 5 MB.';
    if (code === 'NOT_TITULAR_RESPONSIBLE') return 'Solo el responsable oficial titular activo de la universidad puede subir preguntas.';
    if (code === 'DECLARACION_NOT_ACCEPTED') return 'Se requiere que el responsable titular acepte la Declaración Jurada antes de cargar preguntas.';
    if (code === 'STAGE_GATE_CLOSED') return 'La etapa de recepción de preguntas se encuentra cerrada.';
    if (code === 'BATCH_ALREADY_EXISTS') return 'Ya existe un lote oficial cargado. Para realizar un cambio debe solicitar una corrección.';
    if (code === 'QUESTION_NOT_FOUND') return 'La pregunta solicitada no fue encontrada.';
    if (code === 'NO_BATCH_TO_CORRECT') return 'No existe un lote oficial cargado para solicitar corrección.';
    if (code === 'ACTIVE_CORRECTION_REQUEST_EXISTS') return 'Ya existe una solicitud de corrección pendiente o aprobada.';
    if (code === 'CORRECTION_NOT_FOUND') return 'La solicitud de corrección no fue encontrada.';
    if (code === 'CORRECTION_NOT_PENDING' || code === 'REQUEST_ALREADY_RESOLVED') return 'La solicitud de corrección ya fue resuelta previamente.';
    if (code === 'CORRECTION_LOTE_MISMATCH' || code === 'LOTE_NO_LONGER_ACTIVE') return 'El lote anterior no coincide con el lote vigente actual.';
    if (code === 'IDEMPOTENCY_CONFLICT') return 'La clave de idempotencia fue utilizada previamente con parámetros o archivo diferente.';
    if (code === 'OPERATION_IN_PROGRESS') return 'Existe una operación concurrente en curso con esta misma clave. Por favor espere unos momentos.';
    if (code === 'INVALID_FILE_FORMAT') return 'Formato de archivo inválido. Debe ser un archivo Excel (.xlsx).';
    if (code === 'MALFORMED_XLSX') return 'El archivo Excel contiene un formato no compatible o está dañado.';
    if (code === 'FORMULAS_PROHIBITED') return 'El archivo Excel contiene fórmulas no permitidas.';
    if (code === 'LINKS_PROHIBITED') return 'El archivo Excel contiene enlaces externos no permitidos.';
    if (code === 'COMMENTS_PROHIBITED') return 'El archivo Excel contiene comentarios no permitidos.';
    if (code === 'MISSING_REQUIRED_SHEET') return 'El archivo Excel no contiene las hojas requeridas (METADATOS, CATEGORIAS, PREGUNTAS).';
    if (code === 'VALIDATION_FAILED') return 'El archivo contiene errores de validación en su estructura o contenido.';
    if (code === 'USER_NOT_EXPERT') return 'El usuario seleccionado no pertenece al Comité Ad Hoc.';
    if (code === 'USER_DISABLED') return 'El miembro del Comité Ad Hoc se encuentra deshabilitado.';
    if (code === 'EXPERT_ALREADY_ASSIGNED') return 'El miembro del Comité Ad Hoc ya está asignado a este proceso.';
    if (code === 'EXPERT_NOT_FOUND' || code === 'ASSIGNMENT_NOT_FOUND') return 'La asignación del miembro del Comité Ad Hoc no fue encontrada.';
    if (code === 'QUESTION_ALREADY_RESERVED') return 'La pregunta ya se encuentra reservada por otro miembro del Comité.';
    if (code === 'QUESTION_ALREADY_CONFIRMED') return 'La pregunta ya ha sido confirmada en la selección.';
    if (code === 'INDIVIDUAL_QUOTA_EXCEEDED') return backendMessage || 'Ha alcanzado la cantidad requerida de preguntas asignadas para esta especialidad.';
    if (code === 'CATEGORY_QUOTA_EXCEEDED') return 'La cantidad requerida de preguntas para esta especialidad ya ha sido alcanzada.';
    if (code === 'STAGE_NOT_ACTIVE') return 'La etapa de revisión de examen no está activa en este momento.';
    if (code === 'QUESTION_NOT_IN_REVIEW') return 'La pregunta no forma parte del conjunto en revisión o ya fue descartada.';
    if (code === 'CATEGORY_NOT_ASSIGNED') return 'No tiene asignada la especialidad correspondiente a esta pregunta.';
    if (code === 'OBSERVATION_NOT_FOUND') return 'La observación no fue encontrada.';
    if (code === 'OBSERVATION_NOT_OPEN') return 'La observación ya fue resuelta previamente.';
    if (code === 'REPLACEMENT_NOT_FOUND') return 'La pregunta de reemplazo no fue encontrada en el banco.';
    if (code === 'REPLACEMENT_NOT_AVAILABLE') return 'La pregunta seleccionada para reemplazo ya está reservada, confirmada o en revisión.';
    if (code === 'CATEGORY_MISMATCH') return 'La pregunta de reemplazo debe pertenecer a la misma categoría que la original.';
    if (code === 'CANNOT_SUBSTITUTE_SAME_QUESTION') return 'No se puede reemplazar una pregunta por sí misma.';
    if (code === 'CANNOT_SUBSTITUTE_DISCARDED') return 'La pregunta original ya fue descartada previamente.';
    if (code === 'OBSERVATION_QUESTION_MISMATCH') return 'La observación técnica no corresponde a la pregunta seleccionada.';
    if (code === 'MOTIVO_REQUIRED') return 'El motivo es obligatorio.';
    if (code === 'RESOLUCION_REQUIRED') return 'La resolución y su justificación son obligatorias.';
    if (code === 'EXAM_ALREADY_GENERATED') return 'El examen ya ha sido generado para este proceso y es inmutable.';
    if (code === 'EXAM_NOT_FOUND') return 'El examen final aún no ha sido generado para este proceso.';
    if (code === 'PRECONDITION_FAILED') return 'No se cumplen los requisitos para el cierre formal: existen observaciones abiertas o cuotas incompletas.';
    if (code === 'STAGE_CONFLICT') return 'La operación solicitada no es válida para la etapa actual del proceso.';

    if (error.status === 401) return 'Credenciales incorrectas o sesión vencida. Inicie sesión nuevamente.';
    if (error.status === 403) return 'No tiene permiso para esta operación.';
    if (error.status === 404) return 'El recurso solicitado no fue encontrado.';
    if (error.status === 409) return 'El registro ya existe o la operación está en conflicto.';
    if (error.status === 429) return backendMessage || 'Demasiados intentos. Espere antes de volver a intentarlo.';
    if (error.status === 422) return 'Revise los datos ingresados: la solicitud contiene errores de validación.';
    return 'No se pudo completar la operación. Revise los datos o inténtelo nuevamente.';
}
