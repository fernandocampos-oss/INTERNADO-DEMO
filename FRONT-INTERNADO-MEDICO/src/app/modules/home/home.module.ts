import { NgModule } from '@angular/core';
import { HomeComponent } from '@modules/home/home.component';
import { CommonModule } from '@angular/common';
import { HomeRoutingModule } from '@modules/home/home-routing.module';

@NgModule({
    declarations: [HomeComponent],
    imports: [CommonModule, HomeRoutingModule],
    exports: [],
})
export class HomeModule {}
