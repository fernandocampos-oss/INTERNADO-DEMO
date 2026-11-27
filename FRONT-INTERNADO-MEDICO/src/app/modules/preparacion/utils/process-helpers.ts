import { PrepProcess, PrepProcessDetail } from '../models/preparacion.models';

export function toDatetimeLocal(iso?: string | null): string {
    if (!iso) return '';
    try {
        const d = new Date(iso);
        if (isNaN(d.getTime())) return '';
        const pad = (n: number) => n < 10 ? '0' + n : String(n);
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    } catch { return ''; }
}

export function fromDatetimeLocal(val?: string | null): string | null {
    if (!val || !val.trim()) return null;
    try {
        const d = new Date(val);
        return isNaN(d.getTime()) ? null : d.toISOString();
    } catch { return null; }
}

export function getProcessStateHumanLabel(state?: string): string {
    switch (state) {
        case 'BORRADOR':
            return 'Configuración inicial';
        case 'RECEPCION_PREGUNTAS':
            return 'Recepción de preguntas';
        case 'SELECCION_EXPERTOS':
            return 'Selección por Comité Ad Hoc';
        case 'REVISION_EXAMEN':
            return 'Revisión final del examen';
        case 'CERRADO':
            return 'Proceso cerrado';
        case 'GENERADO':
            return 'Cuadernillo generado';
        default:
            return state || 'Sin estado';
    }
}

export function getProcessOperationalHumanLabel(p?: PrepProcessDetail | PrepProcess | null): string {
    if (!p) return 'No disponible';
    const etapaAbierta = (p as PrepProcessDetail).etapaAbierta;
    return etapaAbierta ? 'Abierta' : 'Cerrada';
}

export function getRoleHumanLabel(rol?: string, short: boolean = false): string {
    switch (rol) {
        case 'SUPERADMIN':
            return short ? 'Superadmin' : 'Superadministrador';
        case 'ADMIN':
            return short ? 'Admin' : 'Administrador';
        case 'UNIVERSIDAD':
            return 'Universidad';
        case 'EXPERTO':
            return short ? 'Miembro' : 'Miembro del Comité Ad Hoc';
        default:
            return rol || '';
    }
}
