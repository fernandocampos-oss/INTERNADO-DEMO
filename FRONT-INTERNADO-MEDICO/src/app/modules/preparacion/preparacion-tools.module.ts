import { Component, NgModule } from '@angular/core';

// Production extension point deliberately contains no development tooling.
@Component({ selector: 'prep-tools', template: '' })
export class PreparacionToolsComponent {}
@NgModule({ declarations: [PreparacionToolsComponent], exports: [PreparacionToolsComponent] })
export class PreparacionToolsModule {}
