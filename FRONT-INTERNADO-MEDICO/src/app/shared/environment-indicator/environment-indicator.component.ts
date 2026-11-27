import { Component, OnInit } from '@angular/core';
import { EnvLabel } from '@core/enums/environment.enum';
import { environment } from '@env';

@Component({
  selector: 'app-environment-indicator',
  templateUrl: './environment-indicator.component.html',
  styleUrls: ['./environment-indicator.component.scss'],
})
export class EnvironmentIndicatorComponent implements OnInit {
  environmentName!: string;
  isProd = true;

  constructor() {}

  ngOnInit(): void {
    this.environmentName = environment.label;
    this.isProd = this.environmentName === EnvLabel.PRODUCTION;
  }
}
