import {NgModule} from "@angular/core";
import {ButtonModule} from "primeng/button";
import {InputTextModule} from "primeng/inputtext";
import {CheckboxModule} from "primeng/checkbox";
import {DropdownModule} from "primeng/dropdown";
import {SelectButtonModule} from "primeng/selectbutton";
import {RippleModule} from "primeng/ripple";
import {TableModule} from "primeng/table";
import {DividerModule} from "primeng/divider";
import {DialogModule} from "primeng/dialog";
import {InputTextareaModule} from "primeng/inputtextarea";
import {TooltipModule} from "primeng/tooltip";
import {SliderModule} from "primeng/slider";
import {InputMaskModule} from "primeng/inputmask";
import {BadgeModule} from "primeng/badge";
import {TagModule} from "primeng/tag";
import {FileUploadModule} from "primeng/fileupload";
import {ImageModule} from "primeng/image";
import {AccordionModule} from "primeng/accordion";
import {SplitButtonModule} from "primeng/splitbutton";
import {InputNumberModule} from "primeng/inputnumber";
import {DynamicDialogModule} from "primeng/dynamicdialog";

const PrimeNgComponents = [
    ButtonModule,
    InputTextModule,
    CheckboxModule,
    DropdownModule,
    SelectButtonModule,
    RippleModule,
    TableModule,
    DividerModule,
    DialogModule,
    InputTextareaModule,
    TooltipModule,
    SliderModule,
    InputMaskModule,
    BadgeModule,
    TagModule,
    FileUploadModule,
    ImageModule,
    AccordionModule,
    SplitButtonModule,
    InputNumberModule,
    DynamicDialogModule
];

@NgModule({
    imports: [...PrimeNgComponents],
    exports: [...PrimeNgComponents]
})
export class PrimeNgComponentsModule {}
