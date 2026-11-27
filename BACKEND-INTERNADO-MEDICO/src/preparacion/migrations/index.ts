import { CreateAuditEvents1790035202000 } from './1790035202000-CreateAuditEvents';
import { CreatePreparacionSchema1790035200000 } from './1790035200000-CreatePreparacionSchema';
import { CreateIdentityTables1790035201000 } from './1790035201000-CreateIdentityTables';
import { CreateUniversityTables1790035203000 } from './1790035203000-CreateUniversityTables';
import { CreateContentTables1790035204000 } from './1790035204000-CreateContentTables';
import { CreateProcessTables1790035205000 } from './1790035205000-CreateProcessTables';
import { CreateProcessDesignationAndAcceptanceTables1790035206000 } from './1790035206000-CreateProcessDesignationAndAcceptanceTables';
import { CreateQuestionAndImportTables1790035207000 } from './1790035207000-CreateQuestionAndImportTables';
import { CreateCorrectionRequestTables1790035208000 } from './1790035208000-CreateCorrectionRequestTables';
import { CreateIdempotencyTables1790035209000 } from './1790035209000-CreateIdempotencyTables';
import { CreateExpertTables1790035210000 } from './1790035210000-CreateExpertTables';
import { CreateExpertSelectionTables1790035211000 } from './1790035211000-CreateExpertSelectionTables';
import { HardenExpertSelectionIntegrity1790035212000 } from './1790035212000-HardenExpertSelectionIntegrity';
import { RefactorQuestionUploadToPerCategory1790035213000 } from './1790035213000-RefactorQuestionUploadToPerCategory';
import { CreateExamRevisionAndSubstitutionTables1790035214000 } from './1790035214000-CreateExamRevisionAndSubstitutionTables';
import { CreateExamGenerationAndTraceabilityTables1790035215000 } from './1790035215000-CreateExamGenerationAndTraceabilityTables';
import { CreateAuditPerformanceIndexes1790035216000 } from './1790035216000-CreateAuditPerformanceIndexes';
import { AddAvanzadoGeneralesToProcesoExperto1790035217000 } from './1790035217000-AddAvanzadoGeneralesToProcesoExperto';

// Register only reviewed preparation migration classes, never legacy globs.
export const preparacionMigrations: Function[] = [
  CreatePreparacionSchema1790035200000,
  CreateIdentityTables1790035201000,
  CreateAuditEvents1790035202000,
  CreateUniversityTables1790035203000,
  CreateContentTables1790035204000,
  CreateProcessTables1790035205000,
  CreateProcessDesignationAndAcceptanceTables1790035206000,
  CreateQuestionAndImportTables1790035207000,
  CreateCorrectionRequestTables1790035208000,
  CreateIdempotencyTables1790035209000,
  CreateExpertTables1790035210000,
  CreateExpertSelectionTables1790035211000,
  HardenExpertSelectionIntegrity1790035212000,
  RefactorQuestionUploadToPerCategory1790035213000,
  CreateExamRevisionAndSubstitutionTables1790035214000,
  CreateExamGenerationAndTraceabilityTables1790035215000,
  CreateAuditPerformanceIndexes1790035216000,
  AddAvanzadoGeneralesToProcesoExperto1790035217000,
];
