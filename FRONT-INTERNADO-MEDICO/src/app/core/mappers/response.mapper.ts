import {ApiResponseType} from "@core/enums/api-response-type.enum";
import {ApiResponse} from "@core/models/common/api-response.model";

export class ResponseMapper {

    static api<T>(response: ApiResponse<T>) {
        if (response.codResult === ApiResponseType.SUCCESS) {
            return response.data;
        } else {
            return null;
        }
    }

}
