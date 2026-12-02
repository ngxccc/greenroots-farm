import { applyDecorators, type Type } from "@nestjs/common";
import {
  ApiCreatedResponse,
  ApiExtraModels,
  ApiOkResponse,
  getSchemaPath,
} from "@nestjs/swagger";
import {
  ApiResponseDto,
  PaginatedApiResponseDto,
  PaginationMetaDto,
} from "../dto/api-response.dto";

export { ApiResponseDto, PaginatedApiResponseDto, PaginationMetaDto };

export interface ApiResponseOptions {
  isArray?: boolean;
  nullable?: boolean;
}

const createApiResponseGeneric = (
  responseDecorator: typeof ApiOkResponse,
  model?: Type,
  options?: ApiResponseOptions,
) => {
  if (!model) {
    return applyDecorators(
      ApiExtraModels(ApiResponseDto),
      responseDecorator({
        schema: {
          allOf: [
            { $ref: getSchemaPath(ApiResponseDto) },
            {
              required: ["data"],
              properties: {
                data: {
                  type: "null",
                  default: null,
                },
              },
            },
          ],
        },
      }),
    );
  }

  const isArray = options?.isArray ?? false;
  const isNullable = options?.nullable ?? false;
  const dataSchema = isArray
    ? {
        type: "array",
        items: { $ref: getSchemaPath(model) },
      }
    : isNullable
      ? {
          oneOf: [{ $ref: getSchemaPath(model) }, { type: "null" }],
        }
      : {
          $ref: getSchemaPath(model),
        };

  return applyDecorators(
    ApiExtraModels(ApiResponseDto, model),
    responseDecorator({
      schema: {
        allOf: [
          { $ref: getSchemaPath(ApiResponseDto) },
          {
            required: ["data"],
            properties: {
              data: dataSchema,
            },
          },
        ],
      },
    }),
  );
};

export const ApiOkResponseGeneric = (
  model?: Type,
  options?: ApiResponseOptions,
) => createApiResponseGeneric(ApiOkResponse, model, options);

export const ApiCreatedResponseGeneric = (
  model?: Type,
  options?: ApiResponseOptions,
) => createApiResponseGeneric(ApiCreatedResponse, model, options);

const createApiPaginatedResponse = (
  responseDecorator: typeof ApiOkResponse,
  model: Type,
) => {
  return applyDecorators(
    ApiExtraModels(PaginatedApiResponseDto, PaginationMetaDto, model),
    responseDecorator({
      schema: {
        allOf: [
          { $ref: getSchemaPath(PaginatedApiResponseDto) },
          {
            required: ["data", "meta"],
            properties: {
              data: {
                type: "array",
                items: { $ref: getSchemaPath(model) },
              },
              meta: {
                $ref: getSchemaPath(PaginationMetaDto),
              },
            },
          },
        ],
      },
    }),
  );
};

export const ApiOkResponsePaginated = (model: Type) =>
  createApiPaginatedResponse(ApiOkResponse, model);

export const ApiCreatedResponsePaginated = (model: Type) =>
  createApiPaginatedResponse(ApiCreatedResponse, model);
