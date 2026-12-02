import { ApiProperty } from "@nestjs/swagger";

export class PaginationMetaDto {
  @ApiProperty({
    description: "Current page index (1-based)",
    example: 1,
  })
  page!: number;

  @ApiProperty({
    description: "Number of records per page",
    example: 20,
  })
  limit!: number;

  @ApiProperty({
    description: "Total number of matching records",
    example: 100,
  })
  total!: number;

  @ApiProperty({
    description: "Total number of calculated pages",
    example: 5,
  })
  totalPages!: number;

  @ApiProperty({
    description: "Indicates if there is a next page available",
    example: true,
  })
  hasNextPage!: boolean;

  @ApiProperty({
    description: "Indicates if there is a previous page available",
    example: false,
  })
  hasPrevPage!: boolean;
}

export class ApiResponseDto {
  @ApiProperty({
    description: "Operation success status flag",
    example: true,
  })
  success!: boolean;

  data!: unknown;
}

export class PaginatedApiResponseDto<T> {
  @ApiProperty({
    description: "Operation success status flag",
    example: true,
  })
  success!: boolean;

  data!: T[];

  @ApiProperty({
    description: "Pagination metadata",
    type: () => PaginationMetaDto,
  })
  meta!: PaginationMetaDto;
}
