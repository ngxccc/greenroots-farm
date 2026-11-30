import { ComplaintCategory, FarmingActionType } from "@greenroots/shared";

export const RICH_CUSTOMER_LAST_NAMES = [
  "Nguyễn",
  "Trần",
  "Lê",
  "Phạm",
  "Hoàng",
  "Huỳnh",
  "Phan",
  "Vũ",
  "Võ",
  "Đặng",
  "Bùi",
  "Đỗ",
] as const;

export const RICH_CUSTOMER_MIDDLE_NAMES = [
  "Văn",
  "Thị",
  "Minh",
  "Hoàng",
  "Ngọc",
  "Thanh",
  "Quốc",
  "Anh",
  "Hữu",
  "Gia",
] as const;

export const RICH_CUSTOMER_FIRST_NAMES = [
  "An",
  "Bình",
  "Châu",
  "Dũng",
  "Hà",
  "Hải",
  "Hương",
  "Khoa",
  "Lan",
  "Linh",
  "Long",
  "Mai",
  "Nam",
  "Nga",
  "Phương",
  "Quân",
  "Thảo",
  "Trang",
  "Tuấn",
  "Vy",
] as const;

/** HCMC address template used for deterministic QA customer addresses. */
export interface HcmcAddressTemplate {
  street: string;
  ward: string;
  district: string;
  placeId: string;
  latitude: string;
  longitude: string;
}

export const RICH_HCMC_ADDRESSES: readonly HcmcAddressTemplate[] = [
  {
    street: "45 Lê Lợi",
    ward: "Phường Bến Nghé",
    district: "Quận 1",
    placeId: "mock_place_quan_1_le_loi",
    latitude: "10.77310000",
    longitude: "106.70120000",
  },
  {
    street: "128 Võ Văn Tần",
    ward: "Phường Võ Thị Sáu",
    district: "Quận 3",
    placeId: "mock_place_quan_3_vvt",
    latitude: "10.77640000",
    longitude: "106.68890000",
  },
  {
    street: "88 Phan Xích Long",
    ward: "Phường 2",
    district: "Quận Phú Nhuận",
    placeId: "mock_place_phu_nhuan_pxl",
    latitude: "10.79950000",
    longitude: "106.68940000",
  },
  {
    street: "210 Điện Biên Phủ",
    ward: "Phường 17",
    district: "Quận Bình Thạnh",
    placeId: "mock_place_binh_thanh_dbp",
    latitude: "10.79820000",
    longitude: "106.71050000",
  },
  {
    street: "15 Nguyễn Hữu Thọ",
    ward: "Phường Tân Hưng",
    district: "Quận 7",
    placeId: "mock_place_quan_7_nht",
    latitude: "10.74120000",
    longitude: "106.70110000",
  },
  {
    street: "302 Cộng Hòa",
    ward: "Phường 13",
    district: "Quận Tân Bình",
    placeId: "mock_place_tan_binh_ch",
    latitude: "10.80210000",
    longitude: "106.64780000",
  },
  {
    street: "64 Thảo Điền",
    ward: "Phường Thảo Điền",
    district: "TP. Thủ Đức",
    placeId: "mock_place_thao_dien",
    latitude: "10.80450000",
    longitude: "106.73320000",
  },
  {
    street: "512 Phạm Văn Đồng",
    ward: "Phường Hiệp Bình Chánh",
    district: "TP. Thủ Đức",
    placeId: "mock_place_thu_duc_pvd",
    latitude: "10.83640000",
    longitude: "106.72900000",
  },
  {
    street: "19 Võ Văn Ngân",
    ward: "Phường Linh Chiểu",
    district: "TP. Thủ Đức",
    placeId: "mock_place_thu_duc_vvn",
    latitude: "10.85010000",
    longitude: "106.76210000",
  },
  {
    street: "77 Nguyễn Ảnh Thủ",
    ward: "Phường Hiệp Thành",
    district: "Quận 12",
    placeId: "mock_place_quan_12_nat",
    latitude: "10.87120000",
    longitude: "106.63780000",
  },
] as const;

/** Catalog product template used by the rich QA seed profile. */
export interface RichProductTemplate {
  slug: string;
  name: string;
  categoryKey: string;
  basePrice: number;
  salePrice: number | null;
  unit: string;
  description: string;
  storageInstructions: string;
  isVietGap: boolean;
  isUsda: boolean;
  isSubscriptionEligible: boolean;
  isActive: boolean;
}

export const RICH_EXTRA_CATEGORIES = [
  {
    key: "herbs",
    name: "Rau gia vị",
    slug: "rau-gia-vi",
    description: "Các loại rau thơm và gia vị hữu cơ tươi hái mỗi sáng",
    parentKey: null,
    sortOrder: 3,
  },
  {
    key: "fruits",
    name: "Trái cây hữu cơ",
    slug: "trai-cay-huu-co",
    description: "Trái cây ôn đới và nhiệt đới canh tác chuẩn hữu cơ",
    parentKey: null,
    sortOrder: 4,
  },
  {
    key: "kale_cabbage",
    name: "Cải xoăn & Bắp cải",
    slug: "cai-xoan-bap-cai",
    description: "Các dòng cải họ thập tự giàu chất xơ",
    parentKey: "leafy",
    sortOrder: 1,
  },
  {
    key: "lettuce_group",
    name: "Xà lách thủy canh",
    slug: "xa-lach-thuy-canh",
    description: "Xà lách giòn ngọt trồng nhà màng",
    parentKey: "leafy",
    sortOrder: 2,
  },
  {
    key: "root_tubers",
    name: "Củ quả Đà Lạt",
    slug: "cu-qua-da-lat",
    description: "Khoai tây, cà rốt, củ dền canh tác đất đỏ bazan",
    parentKey: "roots",
    sortOrder: 2,
  },
  {
    key: "mushroom",
    name: "Nấm sạch",
    slug: "nam-sach",
    description: "Nấm hữu cơ trồng nhà lạnh",
    parentKey: "roots",
    sortOrder: 3,
  },
  {
    key: "berries",
    name: "Dâu tây & Quả mọng",
    slug: "dau-tay-qua-mong",
    description: "Dâu tây New Zealand, dâu Nhật trồng giá thể",
    parentKey: "fruits",
    sortOrder: 1,
  },
] as const;

export const RICH_EXTRA_PRODUCTS: readonly RichProductTemplate[] = [
  {
    slug: "cai-xoan-kale-huu-co",
    name: "Cải xoăn Kale hữu cơ",
    categoryKey: "kale_cabbage",
    basePrice: 52000,
    salePrice: 46000,
    unit: "kg",
    description: "Cải xoăn lá xanh đậm giàu vitamin K và chất chống oxy hóa.",
    storageInstructions:
      "Bảo quản ngăn mát 2-5°C, dùng ngon nhất trong 4 ngày.",
    isVietGap: true,
    isUsda: true,
    isSubscriptionEligible: true,
    isActive: true,
  },
  {
    slug: "bap-cai-tim-da-lat",
    name: "Bắp cải tím Đà Lạt",
    categoryKey: "kale_cabbage",
    basePrice: 38000,
    salePrice: null,
    unit: "kg",
    description: "Bắp cải tím cuộn chặt, giòn ngọt, thích hợp trộn salad.",
    storageInstructions: "Bọc màng thực phẩm, giữ lạnh 4-6°C tối đa 7 ngày.",
    isVietGap: true,
    isUsda: false,
    isSubscriptionEligible: true,
    isActive: true,
  },
  {
    slug: "xa-lach-romaine-huu-co",
    name: "Xà lách Romaine hữu cơ",
    categoryKey: "lettuce_group",
    basePrice: 42000,
    salePrice: 36000,
    unit: "kg",
    description: "Xà lách Romaine thân giòn, vị ngọt thanh không đắng.",
    storageInstructions:
      "Giữ nguyên túi thoáng khí ở 2-4°C, rửa trước khi dùng.",
    isVietGap: true,
    isUsda: true,
    isSubscriptionEligible: true,
    isActive: true,
  },
  {
    slug: "xa-lach-lo-lo-xanh",
    name: "Xà lách Lô Lô xanh",
    categoryKey: "lettuce_group",
    basePrice: 36000,
    salePrice: null,
    unit: "kg",
    description: "Lá xà lách xoăn mềm, trồng thủy canh hồi lưu sạch khuẩn.",
    storageInstructions: "Bảo quản ngăn mát 3-5°C, tránh đọng nước trên lá.",
    isVietGap: true,
    isUsda: false,
    isSubscriptionEligible: true,
    isActive: true,
  },
  {
    slug: "ca-rot-baby-da-lat",
    name: "Cà rốt Baby Đà Lạt",
    categoryKey: "root_tubers",
    basePrice: 40000,
    salePrice: null,
    unit: "kg",
    description: "Cà rốt non thu hoạch sớm, vỏ mỏng ngọt tự nhiên.",
    storageInstructions:
      "Cắt bớt cuống lá, bảo quản ngăn mát 4-8°C trong 10 ngày.",
    isVietGap: true,
    isUsda: false,
    isSubscriptionEligible: true,
    isActive: true,
  },
  {
    slug: "cu-den-do-huu-co",
    name: "Củ dền đỏ hữu cơ",
    categoryKey: "root_tubers",
    basePrice: 39000,
    salePrice: 34000,
    unit: "kg",
    description:
      "Củ dền giàu sắt và nitrat tự nhiên, thích hợp nấu súp, ép nước.",
    storageInstructions: "Giữ nơi khô thoáng hoặc ngăn mát tủ lạnh 7-10 ngày.",
    isVietGap: true,
    isUsda: false,
    isSubscriptionEligible: true,
    isActive: true,
  },
  {
    slug: "khoai-tay-vang-huu-co",
    name: "Khoai tây vàng hữu cơ",
    categoryKey: "root_tubers",
    basePrice: 34000,
    salePrice: null,
    unit: "kg",
    description: "Khoai tây ruột vàng dẻo bùi, không chất bảo quản nảy mầm.",
    storageInstructions: "Để nơi tối, khô ráo, thoáng khí ở nhiệt độ phòng.",
    isVietGap: true,
    isUsda: false,
    isSubscriptionEligible: true,
    isActive: true,
  },
  {
    slug: "ca-chua-beef-huu-co",
    name: "Cà chua Beef hữu cơ",
    categoryKey: "cherryTomato",
    basePrice: 55000,
    salePrice: 49000,
    unit: "kg",
    description: "Cà chua thịt dày ít hạt, vị chua dịu cân bằng.",
    storageInstructions:
      "Giữ ở nhiệt độ phòng 20-24°C hoặc ngăn mát khi đã chín.",
    isVietGap: true,
    isUsda: true,
    isSubscriptionEligible: true,
    isActive: true,
  },
  {
    slug: "nam-dui-ga-huu-co",
    name: "Nấm đùi gà hữu cơ",
    categoryKey: "mushroom",
    basePrice: 68000,
    salePrice: null,
    unit: "kg",
    description: "Nấm đùi gà thân chắc giòn, mùi thơm tự nhiên.",
    storageInstructions: "Bảo quản ngăn mát 2-4°C trong túi giấy hoặc hộp kín.",
    isVietGap: true,
    isUsda: false,
    isSubscriptionEligible: false,
    isActive: true,
  },
  {
    slug: "nam-bao-ngu-xam",
    name: "Nấm bào ngư xám",
    categoryKey: "mushroom",
    basePrice: 48000,
    salePrice: 42000,
    unit: "kg",
    description: "Nấm bào ngư xám thu hái lứa đầu, ngọt nước.",
    storageInstructions: "Dùng trong 3 ngày khi bảo quản lạnh 2-4°C.",
    isVietGap: true,
    isUsda: false,
    isSubscriptionEligible: false,
    isActive: true,
  },
  {
    slug: "hung-que-tay-basil",
    name: "Húng quế tây Basil",
    categoryKey: "herbs",
    basePrice: 32000,
    salePrice: null,
    unit: "bó 250g",
    description: "Rau húng quế Ý thơm nồng, chuẩn làm sốt pesto và pasta.",
    storageInstructions: "Bọc giấy ẩm giữ ở ngăn mát 6-8°C, tránh lạnh sâu.",
    isVietGap: true,
    isUsda: true,
    isSubscriptionEligible: true,
    isActive: true,
  },
  {
    slug: "huong-thao-rosemary",
    name: "Hương thảo Rosemary",
    categoryKey: "herbs",
    basePrice: 35000,
    salePrice: null,
    unit: "bó 200g",
    description: "Cành hương thảo tươi giàu tinh dầu, dùng ướp món nướng.",
    storageInstructions: "Bảo quản ngăn mát 3-5°C trong túi zip có giấy thấm.",
    isVietGap: true,
    isUsda: false,
    isSubscriptionEligible: true,
    isActive: true,
  },
  {
    slug: "dau-tay-nhat-hana",
    name: "Dâu tây Nhật Hana",
    categoryKey: "berries",
    basePrice: 185000,
    salePrice: 165000,
    unit: "hộp 500g",
    description: "Dâu tây giống Nhật trồng giá thể treo cao, ngọt thanh.",
    storageInstructions: "Giữ nguyên hộp ở 2-4°C, chỉ rửa ngay trước khi ăn.",
    isVietGap: true,
    isUsda: true,
    isSubscriptionEligible: false,
    isActive: true,
  },
  {
    slug: "dau-tay-new-zealand",
    name: "Dâu tây New Zealand",
    categoryKey: "berries",
    basePrice: 145000,
    salePrice: null,
    unit: "hộp 500g",
    description: "Dâu tây quả mọng đỏ đều, hương thơm đặc trưng Đà Lạt.",
    storageInstructions: "Bảo quản lạnh 2-4°C, dùng trong 2-3 ngày.",
    isVietGap: true,
    isUsda: false,
    isSubscriptionEligible: false,
    isActive: true,
  },
  {
    slug: "bi-ngoi-xanh-da-lat",
    name: "Bí ngòi xanh Đà Lạt (tạm ngưng mùa)",
    categoryKey: "roots",
    basePrice: 36000,
    salePrice: null,
    unit: "kg",
    description: "Bí ngòi non vỏ mỏng, tạm đóng ngoài mùa thu hoạch.",
    storageInstructions: "Bảo quản ngăn mát 5-7°C tối đa 5 ngày.",
    isVietGap: true,
    isUsda: false,
    isSubscriptionEligible: false,
    isActive: false,
  },
] as const;

export const FARMING_LOG_DESCRIPTIONS: Record<
  Exclude<FarmingActionType, "correction">,
  readonly string[]
> = {
  [FarmingActionType.SEEDING]: [
    "Gieo hạt giống hữu cơ đạt chuẩn vào khay giá thể xơ dừa đã xử lý.",
    "Xuống giống luống mới theo mật độ chuẩn 25x25cm.",
  ],
  [FarmingActionType.WATERING]: [
    "Tưới nhỏ giọt tự động buổi sáng sớm 15 phút, kiểm tra độ ẩm đất 65%.",
    "Bổ sung nước tưới phun sương làm mát nhà kính giữa trưa.",
  ],
  [FarmingActionType.BIO_FERTILIZING]: [
    "Bón phân trùn quế ủ hoai kết hợp dịch chuối vi sinh.",
    "Phun phân bón lá hữu cơ rong biển kích thích ra rễ.",
  ],
  [FarmingActionType.WEEDING]: [
    "Làm cỏ thủ công quanh gốc và phủ rơm giữ ẩm bề mặt luống.",
    "Vệ sinh luống trồng, tỉa lá già sát gốc để thông thoáng.",
  ],
  [FarmingActionType.PEST_CONTROL]: [
    "Phun chế phẩm sinh học Neem oil phòng ngừa bọ trĩ và rệp sáp.",
    "Kiểm tra bẫy dính vàng, thả thiên địch bắt sâu ăn lá.",
  ],
  [FarmingActionType.SOIL_TESTING]: [
    "Đo pH đất đạt 6.4, EC ổn định ở 1.2 mS/cm.",
    "Lấy mẫu nước tưới kiểm tra độ dẫn điện và tồn dư nitrat.",
  ],
  [FarmingActionType.HARVESTING]: [
    "Thu hoạch lứa sáng sớm khi trời mát, phân loại ngay tại lô và đưa vào kho lạnh.",
    "Cắt tỉa thu hoạch đạt tiêu chuẩn kích thước, đóng sọt nhựa sạch.",
  ],
};

export const WASTE_REASONS = [
  "Dập nát nhẹ trong quá trình vận chuyển từ Đà Lạt về kho trung chuyển.",
  "Quá hạn sử dụng tối ưu (HSD), loại khỏi kệ bán lẻ để đảm bảo chất lượng.",
  "Héo lá ngoài do dao động nhiệt độ kho lạnh.",
  "Không đạt tiêu chuẩn cảm quan khi đóng gói đơn hàng.",
] as const;

export const WASTE_REJECTION_REASONS = [
  "Số lượng báo hủy chưa khớp biên bản kiểm kho thực tế, vui lòng kiểm đếm lại.",
  "Ảnh chứng minh bị mờ, không rõ mã lô trên tem nhãn.",
] as const;

export const COMPLAINT_REASONS: Record<ComplaintCategory, readonly string[]> = {
  [ComplaintCategory.DAMAGED_WILTED]: [
    "Rau bị dập và héo phần ngọn khi nhận hàng.",
    "Cà chua bị nứt vỡ một số quả ở đáy hộp.",
  ],
  [ComplaintCategory.MISSING_ITEM]: [
    "Thiếu 1 phần sản phẩm trong kiện hàng đã giao.",
    "Shipper giao thiếu túi rau gia vị so với hóa đơn.",
  ],
  [ComplaintCategory.WRONG_ITEM]: [
    "Đặt xà lách Romaine nhưng nhận nhầm sang xà lách Lô Lô.",
    "Sai quy cách đóng gói sản phẩm.",
  ],
  [ComplaintCategory.NOT_FRESH]: [
    "Lá cải có dấu hiệu úa vàng, không tươi như mô tả.",
    "Dâu tây có mùi chua nhẹ khi mở hộp.",
  ],
  [ComplaintCategory.OTHER]: [
    "Giao hàng trễ hơn khung giờ hẹn buổi sáng.",
    "Bao bì bị rách trong lúc vận chuyển.",
  ],
};
