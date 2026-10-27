/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface PartItem {
  id: string;
  name: string;
  date: string; // yyyy-mm-dd or dd/mm/yyyy
  target?: 'vehicle' | 'trailer' | 'machine'; // Specify if it is for the vehicle, the trailer, or a machine
  workerName?: string; // Worker who installed the part
  machineName?: string; // Machine name if targeted at machine
  quantity?: string; // Optional quantity
}

export interface VehicleSpec {
  model?: string; // e.g. "MAN", "Mercedes Actros", "Volvo FH16", "Scania"
  wheel_config?: string; // e.g. "4×2", "6×4", "8×4"
  type?: string; // e.g. "رأس جرار", "شاحنة قلاب", "شاحنة صلبة"
  notes?: string;
}

export interface TrailerSpec {
  type?: string; // e.g. "مقطورة ستائر", "مقطورة جوانب", "مقطورة صهريج", "مقطورة مبردة", "لوبد"
  axles?: string; // e.g. "3 محاور (12 عجلة مزدوجة)", "محوران (8 عجلات مزدوجة)"
  wheel_config?: string;
  notes?: string;
}

export interface MachineSpec {
  type?: string; // e.g. "كمبروسر هواء", "مولد كهرباء", "مخرطة", "مكبس", "مضخة", "ماكينة لحام"
  location?: string; // e.g. "الورشة الميكانيكية", "قسم الكهرباء", "المستودع", "المحطة"
  model?: string;
  notes?: string;
}

// Preset options for Workshop Machines & Stationary Equipment
export const MACHINE_PRESETS = [
  "كمبروسر هواء رئيسي ورشة (Air Compressor)",
  "مولد كهرباء طوارئ احتياطي (Diesel Generator)",
  "مكبس هيدروليكي 50 طن (Hydraulic Press)",
  "مخرطة تسوية وتصنيع قطع غيار (Lathe Machine)",
  "ماكينة لحام ميغ / كهرباء (MIG / Arc Welding)",
  "رافعة جسرية علوية ورشة (Overhead Crane)",
  "مضخة تعبئة وتوزيع وقود وزيوت (Fuel & Oil Pump)",
  "آلة غسيل وتشحيم ضغط عالي (High-Pressure Washer)",
  "جهاز فحص وتشخيص كمبيوتر (OBD Diagnostic Scanner)",
  "رافعة سيارات هيدروليكية عمودين (2-Post Vehicle Lift)",
  "منشار قطع حديد ومعادن (Metal Band Saw)",
  "ضاغط نتروجين وتعبئة إطارات (Nitrogen Tire Inflator)"
];

// Preset options for Vehicles Models & Makes (Trucks, Cars, Buses, Heavy Equipment, Clarks)
export const VEHICLE_MODEL_PRESETS = [
  // شاحنات وقاطرات ثقيلة
  "شاحنة Mercedes Actros (قاطرة)",
  "شاحنة Mercedes Arocs (قلاب/شديد الوعورة)",
  "شاحنة Mercedes Atego (توزيع متوسط)",
  "شاحنة Volvo FH / FH16 (قاطرة)",
  "شاحنة Volvo FMX (أشغال شاقة ومحاجر)",
  "شاحنة MAN TGX (قاطرة خطوط طويلة)",
  "شاحنة MAN TGS (أعمال البناء والإنشاءات)",
  "شاحنة Scania R500 / G420 / S-Series",
  "شاحنة Renault Trucks T / K / C",
  "شاحنة DAF XF / CF",
  "شاحنة IVECO Stralis / T-Way / Eurocargo",
  "شاحنة Sinotruk HOWO / Shacman",
  "شاحنة قلاب ثقيل (Dump Truck)",
  "شاحنة صلبة مسطحة (Rigid Flatbed)",
  "صهريج وقود / ماء / كيميائيات",
  "شاحنة تبريد وتوزيع معزولة",

  // سيارات وبيك اب ودفع رباعي
  "سيارة ركاب سياحية (Sedan / Hatchback)",
  "سيارة بيك اب Pickup (Hilux / D-Max / Land Cruiser)",
  "سيارة دفع رباعي 4x4 (SUV / Station)",
  "سيارة خدمة وصيانة طوارئ متنقلة",
  "سيارة إسعاف / نقل طبي",

  // حافلات ونقل جماعي
  "حافلة نقل عمال / ركاب كبيرة (Coach Bus 50+ راكب)",
  "حافلة متوسطة ميني باص (Coaster / Minibus 30 راكب)",
  "فان نقل ركاب وبضائع (Van / HiAce)",

  // جرافات وآليات ثقيلة
  "جرافة مجنزرة (Bulldozer D6 / D8 / D9)",
  "بوكلين / حفار مجنزر (Crawler Excavator)",
  "بوكلين / حفار دولاب (Wheeled Excavator)",
  "لودر / شارجور (Wheel Loader Cat 950 / 966 / 980)",
  "جريدر تمهيد طرق (Motor Grader)",
  "بوبكات / سكيد ستير (Bobcat / Skid Steer)",
  "رافعة تلسكوبية (Telehandler / Manitou)",
  "مدحلة / هراس طرق وتربة (Compactor Roller)",
  "باك هو لودر / حفار تركيبي (Backhoe Loader JCB)",

  // كلارك ورافعات شوكية
  "كلارك رافعة شوكية ديزل (Diesel Forklift 3-5 طن)",
  "كلارك رافعة شوكية ديزل ثقيل (Heavy Forklift 7-16 طن)",
  "كلارك رافعة شوكية كهربائية مخازن (Electric Forklift)",
  "كلارك 3 عجلات كهربائي للممرات الضيقة (3-Wheel Forklift)",
  "كلارك مناولة وتستيف حاويات (Reach Stacker)",
  "كلارك أراضي وعرة ومواقع (Rough Terrain Forklift 4x4)"
];

// Preset options for Vehicle Wheels & Axles
export const VEHICLE_WHEEL_AXLE_PRESETS = [
  // سيارات وبيك اب
  "4×2 خفيف (محوران - 4 عجلات فردية - سيارات سياحية وبيك اب وفانات)",
  "4×4 دفع رباعي كلي (محوران - 4 عجلات دفع كلي - سيارات جيب وبيك اب)",
  
  // حافلات وشاحنات خفيفة ومتوسطة
  "4×2 حافلة وميني باص (محوران - 6 عجلات: توجيه + جر خلفي مزدوج)",
  "4×2 شاحنة (محوران - 6 عجلات: محور توجيه + محور جر خلفي مزدوج)",

  // شاحنات ثقيلة وحافلات كبيرة
  "6×2 (3 محاور - 8 إلى 10 عجلات: توجيه + محور جر + محور رفع)",
  "6×4 شاحنة ثقيلة (3 محاور - 10 عجلات: توجيه + محورا جر تراندوم مزدوج)",
  "6×6 دفع سداسي كامل (3 محاور - 10 عجلات: للمواقع الوعرة والصحراوية)",
  "8×2 (4 محاور - 12 عجلة: توجيه مزدوج + جر + رفع)",
  "8×4 شاحنة وقلاب ثقيل (4 محاور - 12 عجلة: توجيه مزدوج + محورا جر تراندوم)",
  "8×8 دفع ثماني كامل (4 محاور - 12 عجلة للمهام العسكرية والشاقة جداً)",
  "10×4 حمولات استثنائية (5 محاور - 14 عجلة)",

  // آليات مجنزرة وجرافات
  "سلاسل وجنازير فولاذية مجنزرة (جرافات وبوكلين وحفارات Tracks)",
  "سلاسل وجنازير مطاطية (حفارات ميني وبوبكات مجنزر)",

  // معدات ثقيلة دولاب وكلارك
  "لودر 4 عجلات صخرية ضخمة (Wheel Loader Heavy OTR Tires)",
  "جريدر 6 عجلات دفع وتوجيه (Motor Grader 6-Wheels)",
  "بوبكات / سكيد ستير 4 عجلات صلبة (Skid Steer 4WD)",
  "كلارك 4 عجلات مصمتة / هوائية (Forklift 4-Wheels Solid/Pneumatic)",
  "كلارك 3 عجلات كهربائي (Electric Forklift 3-Wheels)",
  "كلارك مناولة حاويات عجلات متعددة (Reach Stacker Heavy Tires)"
];

// Preset options for Trailer Types
export const TRAILER_TYPE_PRESETS = [
  "مقطورة ستائر (Curtainsider)",
  "مقطورة جوانب (Dropside / Flatbed)",
  "مقطورة مسطحة (Flatbed)",
  "مقطورة صهريج وقود / سوائل (Tanker)",
  "مقطورة صهريج إسمنت وبودرة (Silo)",
  "مقطورة مبردة (Refrigerated / Frigo)",
  "مقطورة قلاب (Tipper Trailer)",
  "لوبد ناقلة آليات ثقيلة (Lowbed)",
  "مقطورة شاسيه حاويات (Container Chassis)",
  "مقطورة قاع منخفض (Lowboy)",
  "مقطورة نقل سيارات (Car Carrier)"
];

// Preset options for Trailer Wheels & Axles
export const TRAILER_AXLE_WHEEL_PRESETS = [
  "محور واحد (عجلتان فرديتان)",
  "محور واحد (4 عجلات مزدوجة)",
  "محوران (4 عجلات فردية)",
  "محوران (8 عجلات مزدوجة - 2 Axles Dual)",
  "3 محاور (6 عجلات فردية سوبر سينجل Super Single)",
  "3 محاور (12 عجلة مزدوجة - 3 Axles Tri-axle Dual)",
  "4 محاور (8 عجلات فردية)",
  "4 محاور (16 عجلة مزدوجة - 4 Axles Quad-axle Dual)",
  "5 محاور فأكثر (لوبد ثقيل 20 عجلة فأكثر)"
];

export interface MaintenanceCard {
  id: string; // Serial number, e.g. "MV-2026-0001" or "MC-2026-0001"
  vehicle_id: string; // Required (Vehicle ID or Machine Name)
  driver_name: string; // Required
  trailer_id?: string; // Optional
  damage_type?: string; // Optional (description)
  date_in: string; // Check-in date & time
  date_out?: string; // Check-out date & time
  status: 'check_in' | 'maintenance' | 'completed';
  destination?: 'workshop' | 'parking'; // Target location (Workshop vs Parking Lot)
  transferred_to_workshop_at?: string; // Timestamp when transferred from parking to workshop
  transferred_to_parking_at?: string; // Timestamp when transferred from workshop to parking
  
  // Fleet / Machine Classification
  item_type?: 'vehicle' | 'machine'; // 'vehicle' (default) or 'machine'
  machine_name?: string; // Explicit machine name when item_type is 'machine'

  // Fleet Specifications
  vehicle_model?: string; // e.g. "MAN", "Mercedes Actros"
  vehicle_wheel_config?: string; // e.g. "2X4", "4X2", "6X4", "8X4"
  trailer_type?: string; // e.g. "مقطورة ستائر", "مقطورة جوانب"
  trailer_wheel_config?: string; // e.g. "3 محاور", "محورين"

  // Maintenance Details
  diagnosis?: string; // Mechanic diagnosis
  repair_details?: string; // Repair details
  parts?: string; // Replaced parts description or list
  work_team?: string; // Work crew / team
  worker_name?: string; // Technician/Worker who performed repair

  // Signatures
  signature_mechanic?: string; // Name or confirmation
  signature_electrician?: string; // Name or confirmation
  signature_manager?: string; // Name or confirmation
}

export interface AppConfig {
  db_path: string;
  html_template: string;
  daily_report_template?: string;
  monthly_report_template?: string;
  default_vehicles: string[];
  default_trailers?: string[];
  default_drivers: string[];
  default_work_teams: string[];
  default_workers: string[];
  default_machines?: string[];
  driver_phones?: Record<string, string>;
  worker_phones?: Record<string, string>;
  vehicle_specs?: Record<string, VehicleSpec>;
  trailer_specs?: Record<string, TrailerSpec>;
  machine_specs?: Record<string, MachineSpec>;
}
