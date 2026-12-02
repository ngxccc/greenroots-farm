import {
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { and, desc, eq, isNull } from "drizzle-orm";
import { API_ERROR_CODES, BUSINESS_RULES } from "@greenroots/shared";
import { MESSAGES } from "@/common/constants/messages.constant";
import {
  DATABASE_CONNECTION,
  type DrizzleDB,
  type DrizzleTx,
} from "@/database/database.module";
import {
  userAddresses,
  users,
  type NewUserAddress,
  type UserAddress,
} from "@/database/schemas";
import type { ResolvedPlace } from "@/modules/geocoding/geocoding.interface";
import { GeocodingService } from "@/modules/geocoding/geocoding.service";
import type { Address, CreateAddressInput, UpdateAddressInput } from "./dto";
import type { ResolvedQuoteAddress } from "./users.interface";

export const ADDRESS_COLUMNS = {
  id: userAddresses.id,
  receiverName: userAddresses.receiverName,
  phoneNumber: userAddresses.phoneNumber,
  streetAddress: userAddresses.streetAddress,
  placeId: userAddresses.placeId,
  ward: userAddresses.ward,
  city: userAddresses.city,
  isDefault: userAddresses.isDefault,
  createdAt: userAddresses.createdAt,
  updatedAt: userAddresses.updatedAt,
} as const;

const ADDRESS_QUOTE_COLUMNS = {
  ...ADDRESS_COLUMNS,
  latitude: userAddresses.latitude,
  longitude: userAddresses.longitude,
} as const;

type AddressRow = Pick<UserAddress, keyof typeof ADDRESS_COLUMNS>;
type AddressQuoteRow = Pick<UserAddress, keyof typeof ADDRESS_QUOTE_COLUMNS>;

@Injectable()
export class AddressService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: DrizzleDB,
    private readonly geocodingService: GeocodingService,
  ) {}

  private toAddress(row: AddressRow): Address {
    return {
      id: row.id,
      receiverName: row.receiverName,
      phoneNumber: row.phoneNumber,
      streetAddress: row.streetAddress,
      placeId: row.placeId,
      ward: row.ward,
      city: row.city,
      isDefault: row.isDefault,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private toResolvedPlaceFields(place: ResolvedPlace) {
    return {
      placeId: place.placeId,
      ward: place.ward.trim() || BUSINESS_RULES.DEFAULT_DELIVERY_CITY,
      city: BUSINESS_RULES.DEFAULT_DELIVERY_CITY,
      latitude: place.latitude.toFixed(8),
      longitude: place.longitude.toFixed(8),
    };
  }

  private addressNotFound(): NotFoundException {
    return new NotFoundException({
      code: API_ERROR_CODES.ADDRESS_NOT_FOUND,
      detail: MESSAGES.ADDRESS.NOT_FOUND,
    });
  }

  private async ensureLiveUser(
    executor: DrizzleDB | DrizzleTx,
    sub: string,
    lockForUpdate: boolean,
  ): Promise<void> {
    const baseQuery = executor
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, sub), isNull(users.deletedAt)));

    // Lock the parent user row first (`users -> user_addresses`) on mutations to serialize per-user
    // writes under READ COMMITTED and prevent 10-row phantom inserts or default 23505 collisions.
    const [row] = lockForUpdate
      ? await baseQuery.for("update")
      : await baseQuery.limit(1);

    if (!row) {
      throw new UnauthorizedException({
        code: API_ERROR_CODES.AUTH_TOKEN_INVALID_OR_EXPIRED,
        detail: MESSAGES.AUTH.TOKEN_INVALID_OR_EXPIRED,
      });
    }
  }

  async listAddresses(sub: string): Promise<Address[]> {
    await this.ensureLiveUser(this.db, sub, false);

    const rows = await this.db
      .select(ADDRESS_COLUMNS)
      .from(userAddresses)
      .where(eq(userAddresses.userId, sub))
      .orderBy(desc(userAddresses.isDefault), desc(userAddresses.createdAt));

    return rows.map((row) => this.toAddress(row));
  }

  async createAddress(
    sub: string,
    input: CreateAddressInput,
  ): Promise<Address> {
    const resolvedPlace = await this.geocodingService.resolvePlace(
      input.placeId,
    );

    return this.db.transaction(async (tx) => {
      await this.ensureLiveUser(tx, sub, true);

      const existing = await tx
        .select({ id: userAddresses.id })
        .from(userAddresses)
        .where(eq(userAddresses.userId, sub));

      if (existing.length >= BUSINESS_RULES.MAX_USER_ADDRESSES) {
        throw new UnprocessableEntityException({
          code: API_ERROR_CODES.ADDRESS_LIMIT_REACHED,
          detail: MESSAGES.ADDRESS.LIMIT_REACHED,
        });
      }

      const shouldBeDefault = existing.length === 0 || input.isDefault === true;

      if (existing.length > 0 && shouldBeDefault) {
        await tx
          .update(userAddresses)
          .set({ isDefault: false })
          .where(
            and(
              eq(userAddresses.userId, sub),
              eq(userAddresses.isDefault, true),
            ),
          );
      }

      const [created] = await tx
        .insert(userAddresses)
        .values({
          userId: sub,
          receiverName: input.receiverName,
          phoneNumber: input.phoneNumber,
          streetAddress: input.streetAddress,
          ...this.toResolvedPlaceFields(resolvedPlace),
          isDefault: shouldBeDefault,
        })
        .returning(ADDRESS_COLUMNS);

      if (!created) {
        throw this.addressNotFound();
      }

      return this.toAddress(created);
    });
  }

  async updateAddress(
    sub: string,
    addressId: string,
    patch: UpdateAddressInput,
  ): Promise<Address> {
    const resolvedPlace =
      patch.placeId !== undefined
        ? await this.geocodingService.resolvePlace(patch.placeId)
        : undefined;

    const values: Partial<NewUserAddress> = {};
    if (patch.receiverName !== undefined) {
      values.receiverName = patch.receiverName;
    }
    if (patch.phoneNumber !== undefined) {
      values.phoneNumber = patch.phoneNumber;
    }
    if (patch.streetAddress !== undefined) {
      values.streetAddress = patch.streetAddress;
    }
    if (resolvedPlace !== undefined) {
      Object.assign(values, this.toResolvedPlaceFields(resolvedPlace));
    }

    return this.db.transaction(async (tx) => {
      await this.ensureLiveUser(tx, sub, true);

      const [updated] = await tx
        .update(userAddresses)
        .set(values)
        .where(
          and(eq(userAddresses.id, addressId), eq(userAddresses.userId, sub)),
        )
        .returning(ADDRESS_COLUMNS);

      if (!updated) {
        throw this.addressNotFound();
      }

      return this.toAddress(updated);
    });
  }

  async setDefaultAddress(sub: string, addressId: string): Promise<Address> {
    return this.db.transaction(async (tx) => {
      await this.ensureLiveUser(tx, sub, true);

      const [target] = await tx
        .select(ADDRESS_COLUMNS)
        .from(userAddresses)
        .where(
          and(eq(userAddresses.id, addressId), eq(userAddresses.userId, sub)),
        )
        .limit(1);

      if (!target) {
        throw this.addressNotFound();
      }

      if (target.isDefault) {
        return this.toAddress(target);
      }

      await tx
        .update(userAddresses)
        .set({ isDefault: false })
        .where(
          and(eq(userAddresses.userId, sub), eq(userAddresses.isDefault, true)),
        );

      const [updated] = await tx
        .update(userAddresses)
        .set({ isDefault: true })
        .where(
          and(eq(userAddresses.id, addressId), eq(userAddresses.userId, sub)),
        )
        .returning(ADDRESS_COLUMNS);

      if (!updated) {
        throw this.addressNotFound();
      }

      return this.toAddress(updated);
    });
  }

  async removeAddress(sub: string, addressId: string): Promise<void> {
    await this.db.transaction(async (tx) => {
      await this.ensureLiveUser(tx, sub, true);

      const [deleted] = await tx
        .delete(userAddresses)
        .where(
          and(eq(userAddresses.id, addressId), eq(userAddresses.userId, sub)),
        )
        .returning({
          id: userAddresses.id,
          isDefault: userAddresses.isDefault,
        });

      if (!deleted) {
        throw this.addressNotFound();
      }

      if (deleted.isDefault) {
        const [newest] = await tx
          .select({ id: userAddresses.id })
          .from(userAddresses)
          .where(eq(userAddresses.userId, sub))
          .orderBy(desc(userAddresses.createdAt), desc(userAddresses.id))
          .limit(1);

        if (newest) {
          await tx
            .update(userAddresses)
            .set({ isDefault: true })
            .where(
              and(
                eq(userAddresses.id, newest.id),
                eq(userAddresses.userId, sub),
              ),
            );
        }
      }
    });
  }

  private toResolvedQuoteAddress(row: AddressQuoteRow): ResolvedQuoteAddress {
    return {
      id: row.id,
      receiverName: row.receiverName,
      phoneNumber: row.phoneNumber,
      formattedAddress: `${row.streetAddress}, ${row.ward}, ${row.city}`,
      placeId: row.placeId,
      ward: row.ward,
      city: row.city,
      latitude: Number(row.latitude),
      longitude: Number(row.longitude),
    };
  }

  async resolveAddressForQuote(
    sub: string,
    addressId?: string,
  ): Promise<ResolvedQuoteAddress> {
    await this.ensureLiveUser(this.db, sub, false);

    const condition = addressId
      ? and(eq(userAddresses.id, addressId), eq(userAddresses.userId, sub))
      : and(eq(userAddresses.userId, sub), eq(userAddresses.isDefault, true));

    const [row] = await this.db
      .select(ADDRESS_QUOTE_COLUMNS)
      .from(userAddresses)
      .where(condition)
      .limit(1);

    if (!row) {
      throw this.addressNotFound();
    }

    return this.toResolvedQuoteAddress(row);
  }

  async resolveOptionalDefaultAddressForQuote(
    sub: string,
  ): Promise<ResolvedQuoteAddress | null> {
    await this.ensureLiveUser(this.db, sub, false);

    const [row] = await this.db
      .select(ADDRESS_QUOTE_COLUMNS)
      .from(userAddresses)
      .where(
        and(eq(userAddresses.userId, sub), eq(userAddresses.isDefault, true)),
      )
      .limit(1);

    return row ? this.toResolvedQuoteAddress(row) : null;
  }
}
