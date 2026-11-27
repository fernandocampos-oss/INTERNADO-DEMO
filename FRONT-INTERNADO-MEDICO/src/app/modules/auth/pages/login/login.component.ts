import {Component, OnInit} from '@angular/core';
import {FormBuilder, FormGroup, Validators} from '@angular/forms';
import {AuthService} from '@core/services/auth.service';
import {LoginRequest} from '@core/interfaces/LoginRequest.model';
import {catchError, EMPTY, finalize, mergeMap} from 'rxjs';
import {FormGroupUtil} from '@core/utils/form-group.util';
import Swal from 'sweetalert2';
import {SwalConfig} from '@core/configs/swal-config';
import {PopupComponent} from '@shared/components/popup/popup.component';
import {RptaExamenInternado} from '@core/enums/ResExamenInternado';
import {UsuarioInterno} from '@core/enums/UsuarioExamenInternado';
import {Router} from '@angular/router';
import {ModulesPath} from '@core/constants/modules-path.constant';
import {AdjudicadorModulePath, OperadorModulePath} from '@core/constants/modules-pages-path.constant';
import {DataLocalStorage} from '@core/enums/DataLocalStorage.enum';
import {UsuarioInternoService} from '@core/services/usuario-interno.service';
import {ReqActualizacionHora} from '@core/models/usuario/UsuarioEvaluacion';

@Component({
    selector: 'app-login',
    templateUrl: './login.component.html',
    styleUrls: ['./login.component.scss'],
})
export class LoginComponent implements OnInit {
    rememberMe = false;
    dark = false;
    isLoading = false;
    isBlocking = false;
    form!: FormGroup;
    checkedPolitica = false;
    acepto = '';
    dialog: any;
    targetCheck: any;
    visible = false;
    btnEstadoLogin = true;
    rptaLogin!: { codResultado: number; mensaje: string; token: string };

    constructor(
        private _formBuilder: FormBuilder,
        private _authService: AuthService,
        private router: Router,
        private usuarioInternoSvc: UsuarioInternoService
    ) {
    }

    get formPoliticaPrivacidad() {
        return this.form.get('politicaPrivacidad');
    }

    ngOnInit(): void {
        this._createForm();
        //this._autoLogout();
        this.checkValues();
    }

    private _createForm() {
        this.form = this._formBuilder.group({
            username: ['', [Validators.required, Validators.minLength(4)]],
            password: ['', [Validators.required, Validators.minLength(4)]],
            politicaPrivacidad: [false, Validators.required],
        });
    }

    checkValues(): void {
        this.formPoliticaPrivacidad?.valueChanges.subscribe(
            (value: string[]) => {
                if (value.length === 0) {
                    this.checkedPolitica = false;
                    return;
                }
                this.onCheckboxAceptoChange();
                this.checkedPolitica = true;
            }
        );
    }

    private _autoLogout() {
        const isAuthenticated = this._authService.isAuthenticated();
        // console.log('_autoLogout-isAuthenticated', isAuthenticated);

        if (isAuthenticated) {
            this._authService.logout();
        }
    }

    onLogin() {
        if (!this.form.valid) {
            FormGroupUtil.markAllAsTouchedAndDirty(this.form);
            return;
        }
        const request = this.form.value as LoginRequest;
        // console.log(request);
        this.isBlocking = true;
        this._authService
            .login(request)
            .pipe(
                catchError(() => {
                    Swal.fire({
                        position: SwalConfig.MESSAGE_POSITION,
                        icon: 'error',
                        title: 'Ha ocurrido un error',
                        showConfirmButton: false,
                        timer: SwalConfig.MESSAGE_DURATION,
                    });
                    return EMPTY;
                }),
                mergeMap((responseLogin) => {
                    if (!responseLogin.token) {
                        Swal.fire({
                            position: SwalConfig.MESSAGE_POSITION,
                            icon: 'warning',
                            title: 'No se pudo obtener la información del usuario.',
                            showConfirmButton: false,
                            timer: SwalConfig.MESSAGE_DURATION,
                        });
                        return EMPTY;
                    }
                    this.rptaLogin = responseLogin;
                    return this._authService.verificarUsuarioEvaluacion({
                        username: request.username,
                    });
                }),
                finalize(() => (this.isBlocking = false))
            )
            .subscribe({
                next: (rptaVerificacion) => {
                    if (
                        rptaVerificacion.codResultado ===
                        RptaExamenInternado.NO_DATA
                    ) {
                        Swal.fire({
                            position: SwalConfig.MESSAGE_POSITION,
                            icon: 'info',
                            title: rptaVerificacion.mensaje,
                            showConfirmButton: false,
                            timer: SwalConfig.MESSAGE_DURATION,
                        });
                        return;
                    }
                    if (rptaVerificacion.data.horaFin) {
                        Swal.fire({
                            position: SwalConfig.MESSAGE_POSITION,
                            icon: 'info',
                            title: 'Ya cuenta con registro. No puede ingresar',
                            showConfirmButton: false,
                            timer: SwalConfig.MESSAGE_DURATION,
                        });
                        return;
                    }
                    this._authService.OnLoginSuccess(
                        this.rptaLogin.token,
                        request.username
                    );
                    const isOperador =
                        rptaVerificacion.data.rol == UsuarioInterno.MEDICO;
                    const isAdministrador =
                        rptaVerificacion.data.rol ==
                        UsuarioInterno.ADMINISTRADOR;
                    const isAdjudicador =
                        rptaVerificacion.data.rol ==
                        UsuarioInterno.ADJUDICADOR;
                    const isRolValid = isOperador || isAdministrador || isAdjudicador;
                    if (!isRolValid) {
                        Swal.fire({
                            position: SwalConfig.MESSAGE_POSITION,
                            icon: 'warning',
                            title: 'Usuario, contraseña o rol incorrectos.',
                            showConfirmButton: false,
                            timer: SwalConfig.MESSAGE_DURATION,
                        });
                    }
                    localStorage.setItem(
                        DataLocalStorage.USERNAME,
                        request.username
                    );
                    localStorage.setItem(
                        DataLocalStorage.ROL,
                        rptaVerificacion.data.rol.toString()
                    );
                    localStorage.setItem(
                        DataLocalStorage.ESPECIALIDAD,
                        rptaVerificacion.data.codEspecialidad.toString()
                    );
                    this.redireccionar(rptaVerificacion.data.rol);
                    this.registrarHoraInicio(request.username);
                },
                error: (e) => {
                    if (e.error.codResultado === RptaExamenInternado.INFO) {
                        Swal.fire({
                            position: SwalConfig.MESSAGE_POSITION,
                            icon: 'warning',
                            title: e.error.mensaje,
                            showConfirmButton: false,
                            timer: SwalConfig.MESSAGE_DURATION,
                        });
                        return;
                    }
                    if (e.error.codResultado === RptaExamenInternado.ERROR) {
                        Swal.fire({
                            position: SwalConfig.MESSAGE_POSITION,
                            icon: 'error',
                            title: 'Ha ocurrido un error',
                            showConfirmButton: false,
                            timer: SwalConfig.MESSAGE_DURATION,
                        });
                        return;
                    }
                },
            });
    }

    redireccionar(rol: number): void {
        if (rol === UsuarioInterno.ADMINISTRADOR) {
            this.router.navigate([ModulesPath.ADMIN_EVALUADOR]);
        }
        if (rol === UsuarioInterno.MEDICO) {
            this.router.navigate([
                ModulesPath.OPERADOR,
                OperadorModulePath.EVALUACIONS,
            ]);
        }
        if (rol === UsuarioInterno.ADJUDICADOR) {
            //this.router.navigate([ModulesPath.ADJUDICADOR]);
            this.router.navigate([
                ModulesPath.ADJUDICADOR,
                AdjudicadorModulePath.ADJUDICACION,
            ]);
        }
    }

    registrarHoraInicio(username: string): void {
        const reqData: ReqActualizacionHora = {
            horaFin: null,
            horaIni: new Date(),
        };
        this.usuarioInternoSvc.actualizarHora(username, reqData).subscribe();
    }

    // POLITICA DE PRIVACIDAD
    detail() {
        const dialogRef = this.dialog.open(PopupComponent, {
            disableClose: true,
            width: '450px',
        });

        dialogRef.afterClosed().subscribe((result: any) => {
            document.location.reload();
            // console.log(`Dialog result: ${result}`);
        });
    }

    onCheckboxAceptoChange() {
        this.btnEstadoLogin = false;
        this.visible = true;
    }
}
