/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from "react";
import { MaintenanceCard, PartItem, VehicleSpec, TrailerSpec } from "../types";
import { 
  Wrench, 
  Hammer, 
  RefreshCw, 
  CheckCircle2, 
  AlertTriangle, 
  Cpu, 
  Plus, 
  Trash2, 
  Phone, 
  Warehouse,
  Search,
  Truck,
  User,
  Clock,
  Eye,
  X,
  FileText,
  Calendar,
  Layers,
  ArrowRightLeft,
  ChevronLeft
} from "lucide-react";

interface RepairItem {
  id: string;
  description: string;
  workers: string[];
}

interface MaintenanceFormProps {
  defaultWorkTeams: string[];
  defaultWorkers: string[];
  cards: MaintenanceCard[];
  workerPhones?: Record<string, string>;
  driverPhones?: Record<string, string>;
  vehicleSpecs?: Record<string, VehicleSpec>;
  trailerSpecs?: Record<string, TrailerSpec>;
  initialCardId?: string;
  onNavigateToParking?: () => void;
  onNavigateToCheckIn?: () => void;
  onSuccess: () => void;
}

export default function MaintenanceForm({ 
  defaultWorkTeams, 
  defaultWorkers, 
  cards, 
  workerPhones = {},
  driverPhones = {},
  vehicleSpecs = {},
  trailerSpecs = {},
  initialCardId,
  onNavigateToParking,
  onNavigateToCheckIn,
  onSuccess 
}: MaintenanceFormProps) {
  const [selectedCardId, setSelectedCardId] = useState(initialCardId || "");
  const [diagnosis, setDiagnosis] = useState("");
  const [partsList, setPartsList] = useState<PartItem[]>([]);
  const [newPartName, setNewPartName] = useState("");
  const [newPartDate, setNewPartDate] = useState(new Date().toISOString().split("T")[0]);
  const [newPartTarget, setNewPartTarget] = useState<'vehicle' | 'trailer'>('vehicle');
  const [workTeam, setWorkTeam] = useState("");
  
  // Search & Filters for vehicles in the workshop
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<"all" | "truck" | "trailer">("all");
  
  // Dynamic list of repairs, each with description and list of workers
  const [repairs, setRepairs] = useState<RepairItem[]>([
    { id: "1", description: "", workers: [] }
  ]);
  
  // Custom technical workers added in the current session
  const [tempCustomWorkers, setTempCustomWorkers] = useState<string[]>([]);
  
  const [successWord, setSuccessWord] = useState("");
  const [errorWord, setErrorWord] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  // Transfer state to parking lot
  const [transferringId, setTransferringId] = useState<string | null>(null);
  const [transferNotification, setTransferNotification] = useState<{ message: string; type: "success" | "error" } | null>(null);
  const [modalCard, setModalCard] = useState<MaintenanceCard | null>(null);

  // Filter cards to find ones that are active and inside the workshop
  const activeCards = useMemo(() => {
    return cards.filter(c => (c.status === "check_in" || c.status === "maintenance") && c.destination !== "parking");
  }, [cards]);

  const parkedCount = useMemo(() => {
    return cards.filter(c => (c.status === "check_in" || c.status === "maintenance") && c.destination === "parking").length;
  }, [cards]);

  // Statistics of vehicles currently in workshop
  const stats = useMemo(() => {
    const total = activeCards.length;
    const trucksCount = activeCards.filter(c => c.vehicle_id && c.vehicle_id !== "—").length;
    const trailersCount = activeCards.filter(c => c.trailer_id && c.trailer_id.trim().length > 0 && c.trailer_id !== "—").length;
    return { total, trucksCount, trailersCount };
  }, [activeCards]);

  // Filtered cards based on search and type filter
  const filteredActiveCards = useMemo(() => {
    return activeCards.filter(c => {
      // Type filter
      if (filterType === "truck" && (!c.vehicle_id || c.vehicle_id === "—")) return false;
      if (filterType === "trailer" && (!c.trailer_id || c.trailer_id === "—")) return false;

      // Search query
      if (!searchQuery.trim()) return true;
      const q = searchQuery.trim().toLowerCase();
      const matchId = (c.id || "").toLowerCase().includes(q);
      const matchVehicle = (c.vehicle_id || "").toLowerCase().includes(q);
      const matchTrailer = (c.trailer_id || "").toLowerCase().includes(q);
      const matchDriver = (c.driver_name || "").toLowerCase().includes(q);
      const matchDamage = (c.damage_type || "").toLowerCase().includes(q);

      return matchId || matchVehicle || matchTrailer || matchDriver || matchDamage;
    });
  }, [activeCards, searchQuery, filterType]);

  // Track loaded card and user dirty state to prevent background SSE/polling from wiping active typing
  const loadedCardIdRef = useRef<string>("");
  const isDirtyRef = useRef<boolean>(false);

  useEffect(() => {
    if (initialCardId) {
      setSelectedCardId(initialCardId);
      isDirtyRef.current = false;
    }
  }, [initialCardId]);

  // Format date helper
  const formatDateTime = (dateStr?: string) => {
    if (!dateStr) return "—";
    return dateStr.replace("T", " ");
  };

  const getRelativeTime = (dateStr?: string) => {
    if (!dateStr) return "";
    try {
      const diffMs = Date.now() - new Date(dateStr).getTime();
      const diffHrs = Math.floor(diffMs / (1000 * 60 * 60));
      const diffDays = Math.floor(diffHrs / 24);

      if (diffDays > 0) return `منذ ${diffDays} يوم`;
      if (diffHrs > 0) return `منذ ${diffHrs} ساعة`;
      return "منذ قليل";
    } catch {
      return "";
    }
  };

  // Load card data from card model into local form state
  const loadCardData = (card: MaintenanceCard) => {
    setDiagnosis(card.diagnosis || "");
    setWorkTeam(card.work_team || "");

    let loadedParts: PartItem[] = [];
    const cardParts = card.parts || "";
    try {
      if (cardParts.trim().startsWith("[")) {
        const parsed = JSON.parse(cardParts);
        if (Array.isArray(parsed)) {
          loadedParts = parsed
            .filter((item: any) => (item.name || item.description || "").trim().length > 0 && (item.name || item.description || "").trim() !== "[]")
            .map((item: any, idx: number) => ({
              id: item.id || `part_${idx}_${Date.now()}`,
              name: item.name || item.description || "",
              date: item.date || "",
              target: item.target || "vehicle"
            }));
        }
      }
    } catch (e) {
      // ignore
    }

    if (loadedParts.length === 0 && cardParts.trim().length > 0 && cardParts.trim() !== "[]") {
      loadedParts = [
        {
          id: `part_fallback_${Date.now()}`,
          name: cardParts,
          date: card.date_out || card.date_in || new Date().toISOString().split("T")[0]
        }
      ];
    }
    setPartsList(loadedParts);

    let loadedRepairs: RepairItem[] = [];
    const cardRepairDetails = card.repair_details || "";
    try {
      if (cardRepairDetails.trim().startsWith("[")) {
        const parsed = JSON.parse(cardRepairDetails);
        if (Array.isArray(parsed)) {
          loadedRepairs = parsed
            .filter((item: any) => (item.description || item.action || "").trim().length > 0 && (item.description || item.action || "").trim() !== "[]")
            .map((item: any, idx: number) => ({
              id: item.id || `rep_${idx}_${Date.now()}`,
              description: item.description || item.action || "",
              workers: Array.isArray(item.workers) ? item.workers : (item.worker_name ? [item.worker_name] : (item.worker ? [item.worker] : []))
            }));
        }
      }
    } catch (e) {
      // ignore
    }

    if (loadedRepairs.length === 0 && cardRepairDetails.trim().length > 0 && cardRepairDetails.trim() !== "[]") {
      loadedRepairs = [
        {
          id: `rep_fallback_${Date.now()}`,
          description: cardRepairDetails,
          workers: card.worker_name ? [card.worker_name] : []
        }
      ];
    }

    setRepairs(loadedRepairs.length > 0 ? loadedRepairs : [{ id: "1", description: "", workers: [] }]);

    const currentWorkersFromCard = card.worker_name 
      ? card.worker_name.split(/[،,\n\r]+/).map((w: string) => w.trim()).filter((w: string) => w.length > 0)
      : [];
    const loadedCustomWorkers = currentWorkersFromCard.filter(
      (w) => !defaultWorkers.includes(w) && w !== "—" && w !== "لم يحدد"
    );
    if (loadedCustomWorkers.length > 0) {
      setTempCustomWorkers(prev => Array.from(new Set([...prev, ...loadedCustomWorkers])));
    }

    setErrorWord("");
    setSuccessWord("");
  };

  // ONLY load card info when the user selects a DIFFERENT card
  useEffect(() => {
    if (!selectedCardId) {
      loadedCardIdRef.current = "";
      isDirtyRef.current = false;
      setDiagnosis("");
      setPartsList([]);
      setWorkTeam("");
      setRepairs([{ id: "1", description: "", workers: [] }]);
      return;
    }

    if (selectedCardId !== loadedCardIdRef.current) {
      loadedCardIdRef.current = selectedCardId;
      isDirtyRef.current = false;
      const card = cards.find(c => c.id === selectedCardId);
      if (card) {
        loadCardData(card);
      }
    }
  }, [selectedCardId, cards]);

  // Action: Transfer vehicle from Workshop to Parking Lot
  const handleTransferToParking = async (card: MaintenanceCard) => {
    const vIdentifier = card.vehicle_id ? `الشاحنة (${card.vehicle_id})` : `المقطورة (${card.trailer_id || card.id})`;
    
    setTransferringId(card.id);
    setTransferNotification(null);

    try {
      const response = await fetch(`/api/cards/${card.id}/transfer-to-parking`, {
        method: "POST",
        headers: { "Content-Type": "application/json" }
      });

      if (response.ok) {
        setTransferNotification({
          message: `تم نقل ${vIdentifier} بنجاح إلى موقف المركبات والحظيرة!`,
          type: "success"
        });

        // If this vehicle was currently selected for maintenance, clear selection
        if (selectedCardId === card.id) {
          setSelectedCardId("");
          loadedCardIdRef.current = "";
          isDirtyRef.current = false;
        }

        onSuccess();
      } else {
        const data = await response.json();
        setTransferNotification({
          message: data.error || "فشل نقل المركبة إلى موقف المركبات",
          type: "error"
        });
      }
    } catch (err) {
      setTransferNotification({
        message: "حدث خطأ في الاتصال بالخادم أثناء نقل المركبة إلى الموقف",
        type: "error"
      });
    } finally {
      setTransferringId(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCardId) {
      setErrorWord("يرجى اختيار بطاقة صيانة أولاً");
      return;
    }

    // Validate repairs list - optional if empty, but if there's any text, we validate workers
    const validRepairs = repairs.filter(r => r.description.trim().length > 0);

    for (let i = 0; i < validRepairs.length; i++) {
      if (validRepairs[i].workers.length === 0) {
        setErrorWord(`يرجى تحديد عامل فني واحد على الأقل للعطب رقم ${i + 1}: ("${validRepairs[i].description.substring(0, 30)}...")`);
        return;
      }
    }

    // Gather all workers across all repairs for the worker_name field
    const uniqueWorkers = Array.from(
      new Set(validRepairs.flatMap(r => r.workers))
    ) as string[];
    const allWorkers = uniqueWorkers.filter(w => w && w.trim().length > 0);

    const finalWorkerName = allWorkers.join("، ");

    setIsLoading(true);
    setErrorWord("");
    setSuccessWord("");

    try {
      const response = await fetch(`/api/cards/${selectedCardId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          diagnosis,
          repair_details: validRepairs.length > 0 ? JSON.stringify(validRepairs) : "",
          parts: partsList.length > 0 ? JSON.stringify(partsList) : "",
          work_team: workTeam,
          worker_name: finalWorkerName,
          status: "maintenance" // Elevate to maintenance status
        }),
      });

      const res = await response.json();
      if (response.ok) {
        setSuccessWord("تم حفظ تفاصيل الصيانة وتشخيص الأعطال وتحديد العمال المنفذين لكل عطب بنجاح!");
        isDirtyRef.current = false;
        loadedCardIdRef.current = "";
        onSuccess();
      } else {
        setErrorWord(res.error || "فشل حفظ تفاصيل الصيانة");
      }
    } catch (err) {
      setErrorWord("حدث خطأ في الاتصال بالخادم");
    } finally {
      setIsLoading(false);
    }
  };

  const selectedCard = cards.find(c => c.id === selectedCardId);

  return (
    <div className="bg-white rounded-xl sm:rounded-2xl border border-slate-200" id="maintenance-panel">
      {/* Top Header */}
      <div className="border-b border-slate-100 px-4 sm:px-6 py-4 sm:py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/50">
        <div className="flex items-center gap-3">
          <div className="bg-blue-600 text-white p-2.5 rounded-xl shadow-xs shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-extrabold text-slate-900" style={{ fontSize: "18px" }}>
                مركبات الورشة الفنية وقسم الصيانة
              </h2>
              <span className="bg-blue-100 text-blue-800 text-xs px-2.5 py-0.5 rounded-full font-bold">
                {activeCards.length} مركبة داخل الورشة
              </span>
            </div>
            <p className="text-[10px] sm:text-xs text-slate-400 mt-0.5">
              عرض مربعات المركبات بالورشة، نقل المركبة للموقف، وتعبئة تشخيص الميكانيكي وتفاصيل الإصلاح
            </p>
          </div>
        </div>

        {/* Quick action to open parking if vehicles exist */}
        {parkedCount > 0 && onNavigateToParking && (
          <button
            type="button"
            onClick={onNavigateToParking}
            className="self-start sm:self-auto flex items-center gap-2 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-xl text-xs font-bold transition cursor-pointer shadow-2xs"
            title="الانتقال إلى موقف المركبات والحظيرة"
          >
            <Warehouse className="w-4 h-4 text-amber-600" />
            <span>الموقف ({parkedCount} مركبة متوقفة) ←</span>
          </button>
        )}
      </div>

      <div className="p-4 sm:p-6 space-y-6">
        {/* Transfer Notification Banner */}
        {transferNotification && (
          <div 
            className={`p-3.5 rounded-xl text-xs font-bold flex items-center justify-between gap-3 animate-fadeIn ${
              transferNotification.type === "success" 
                ? "bg-emerald-50 text-emerald-900 border border-emerald-300" 
                : "bg-rose-50 text-rose-900 border border-rose-300"
            }`}
          >
            <div className="flex items-center gap-2">
              {transferNotification.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              )}
              <span>{transferNotification.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setTransferNotification(null)}
              className="text-slate-400 hover:text-slate-600 p-1 rounded-md"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Notice if vehicles are waiting in parking */}
        {parkedCount > 0 && onNavigateToParking && (
          <div className="bg-amber-50/90 border border-amber-300 text-amber-950 p-3.5 rounded-xl text-xs flex items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <Warehouse className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                توجد <strong>{parkedCount}</strong> مركبات/مقطورات متوقفة في <strong>موقف المركبات والحظيرة</strong> بانتظار التوجيه إلى الورشة.
              </span>
            </div>
            <button
              type="button"
              onClick={onNavigateToParking}
              className="font-bold text-amber-800 hover:text-amber-950 bg-amber-100 hover:bg-amber-200 px-3 py-1.5 rounded-lg text-[11px] transition shrink-0 cursor-pointer"
            >
              فتح موقف المركبات ←
            </button>
          </div>
        )}

        {/* Search & Filter Controls Bar (Matching Parking Lot design) */}
        {activeCards.length > 0 && (
          <div className="bg-slate-50/80 rounded-xl sm:rounded-2xl border border-slate-200 p-3 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث برقم الشاحنة، المقطورة، اسم السائق، أو رقم البطاقة..."
                className="w-full pr-10 pl-3 py-2 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:border-blue-500 transition"
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery("")}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 text-xs cursor-pointer"
                >
                  مسح
                </button>
              )}
            </div>

            {/* Filter Pills */}
            <div className="flex items-center gap-2 shrink-0 overflow-x-auto scrollbar-none">
              <div className="flex bg-slate-200/70 p-1 rounded-xl text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setFilterType("all")}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    filterType === "all" ? "bg-white text-slate-900 shadow-2xs font-extrabold" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  الكل ({activeCards.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterType("truck")}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    filterType === "truck" ? "bg-white text-blue-600 shadow-2xs font-extrabold" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  شاحنات ({stats.trucksCount})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterType("trailer")}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    filterType === "trailer" ? "bg-white text-purple-600 shadow-2xs font-extrabold" : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  مقطورات ({stats.trailersCount})
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Vehicles Grid / Empty State */}
        {activeCards.length === 0 ? (
          <div className="text-center py-10 space-y-3 bg-slate-50 rounded-xl border border-dashed border-slate-200">
            <div className="w-14 h-14 bg-blue-50 text-blue-500 rounded-2xl flex items-center justify-center mx-auto border border-blue-200">
              <Wrench className="w-7 h-7" />
            </div>
            <h3 className="text-slate-800 font-extrabold text-base">لا توجد مركبات داخل الورشة الفنية حالياً</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto px-4">
              جميع المركبات إما متوقفة في موقف المركبات والحظيرة، أو منتهية الصيانة وجرى تسليمها.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              {onNavigateToParking && parkedCount > 0 && (
                <button
                  type="button"
                  onClick={onNavigateToParking}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  <Warehouse className="w-4 h-4" />
                  <span>توجيه مركبة من الموقف إلى الورشة ({parkedCount})</span>
                </button>
              )}
              {onNavigateToCheckIn && (
                <button
                  type="button"
                  onClick={onNavigateToCheckIn}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>تسجيل دخول مركبة جديدة</span>
                </button>
              )}
            </div>
          </div>
        ) : filteredActiveCards.length === 0 ? (
          <div className="text-center py-8 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-500">
            لا توجد مركبات داخل الورشة تطابق معايير البحث أو التصفية الحالية.
          </div>
        ) : (
          /* Responsive Grid of Workshop Vehicle Squares (matching Parking Lot layout) */
          <div>
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="text-xs font-black text-slate-700">
                مركبات الورشة (اضغط على أي مركبة للبدء في تشخيصها وإصلاحها):
              </span>
              <span className="text-[11px] font-bold text-slate-400">
                {filteredActiveCards.length} من {activeCards.length}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
              {filteredActiveCards.map((card) => {
                const isSelected = selectedCardId === card.id;
                const isTransferring = transferringId === card.id;
                const driverPhone = card.driver_name ? driverPhones[card.driver_name.trim()] : undefined;
                const vehicleModelBadge = card.vehicle_model || (card.vehicle_id ? vehicleSpecs[card.vehicle_id]?.model : undefined);
                const vehicleWheelBadge = card.vehicle_wheel_config || (card.vehicle_id ? vehicleSpecs[card.vehicle_id]?.wheel_config : undefined);
                const trailerTypeBadge = card.trailer_type || (card.trailer_id ? trailerSpecs[card.trailer_id]?.type : undefined);
                const trailerWheelBadge = card.trailer_wheel_config || (card.trailer_id ? trailerSpecs[card.trailer_id]?.axles : undefined);

                return (
                  <div
                    key={card.id}
                    className={`bg-white rounded-2xl border transition-all flex flex-col justify-between overflow-hidden ${
                      isSelected
                        ? "border-blue-600 ring-2 ring-blue-500/30 shadow-md bg-blue-50/15"
                        : "border-slate-200/90 shadow-2xs hover:shadow-sm hover:border-blue-400"
                    }`}
                  >
                    {/* Card Header */}
                    <div className="p-4 sm:p-4.5 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className={`p-2 rounded-xl shrink-0 transition ${
                            isSelected ? "bg-blue-600 text-white shadow-xs" : "bg-blue-100 text-blue-800"
                          }`}>
                            <Truck className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono text-xs font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                                {card.id}
                              </span>
                              <span className="text-[10px] font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200 flex items-center gap-1">
                                <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse"></span>
                                <span>في الورشة</span>
                              </span>
                              {card.status === "maintenance" ? (
                                <span className="text-[9px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.2 rounded-md">
                                  قيد الصيانة
                                </span>
                              ) : (
                                <span className="text-[9px] font-bold text-slate-600 bg-slate-100 px-1.5 py-0.2 rounded-md">
                                  دخول جديد
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400 block mt-0.5 flex items-center gap-1">
                              <Clock className="w-3 h-3 text-slate-400" />
                              <span>دخول: {formatDateTime(card.date_in)} ({getRelativeTime(card.date_in)})</span>
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => setModalCard(card)}
                          className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition cursor-pointer"
                          title="معاينة بيانات البطاقة"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Vehicle & Trailer Details */}
                      <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-500 font-semibold flex items-center gap-1">
                            <Truck className="w-3.5 h-3.5 text-slate-400" />
                            <span>رقم الشاحنة:</span>
                          </span>
                          <div className="flex items-center gap-1.5 flex-wrap justify-end">
                            <span className="font-extrabold text-slate-900 font-mono text-sm">
                              {card.vehicle_id || "—"}
                            </span>
                            {vehicleModelBadge && (
                              <span className="text-[10px] font-bold bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded border border-blue-200">
                                {vehicleModelBadge}
                              </span>
                            )}
                            {vehicleWheelBadge && (
                              <span className="text-[10px] font-black bg-slate-200 text-slate-800 px-1.5 py-0.5 rounded border border-slate-300 font-mono" dir="ltr">
                                {vehicleWheelBadge}
                              </span>
                            )}
                          </div>
                        </div>

                        {card.trailer_id && card.trailer_id !== "—" && (
                          <div className="flex items-center justify-between text-xs pt-1.5 border-t border-slate-200/60">
                            <span className="text-slate-500 font-semibold flex items-center gap-1">
                              <span className="text-[10px] bg-purple-100 text-purple-700 px-1 rounded font-bold">مقطورة</span>
                              <span>رقم المقطورة:</span>
                            </span>
                            <div className="flex items-center gap-1.5 flex-wrap justify-end">
                              <span className="font-bold text-purple-900 font-mono">
                                {card.trailer_id}
                              </span>
                              {trailerTypeBadge && (
                                <span className="text-[10px] font-bold bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded border border-purple-200">
                                  {trailerTypeBadge}
                                </span>
                              )}
                              {trailerWheelBadge && (
                                <span className="text-[10px] font-bold bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded border border-slate-300">
                                  {trailerWheelBadge}
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        <div className="flex items-center justify-between text-xs pt-1.5 border-t border-slate-200/60">
                          <span className="text-slate-500 font-semibold flex items-center gap-1">
                            <User className="w-3.5 h-3.5 text-slate-400" />
                            <span>السائق:</span>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-slate-800" style={{ fontSize: "14px" }}>
                              {card.driver_name || "—"}
                            </span>
                            {driverPhone && (
                              <a
                                href={`tel:${driverPhone}`}
                                className="text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 p-1 rounded-md transition"
                                title={`اتصال بالسائق: ${driverPhone}`}
                              >
                                <Phone className="w-3 h-3 text-emerald-600" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Complaint / Defect */}
                      {card.damage_type && card.damage_type !== "—" ? (
                        <div className="bg-amber-50/50 rounded-xl p-2.5 border border-amber-100 text-xs">
                          <div className="flex items-center gap-1 text-[11px] font-bold text-amber-800 mb-0.5">
                            <FileText className="w-3 h-3 text-amber-600" />
                            <span>العطب المشتكى منه:</span>
                          </div>
                          <p className="text-slate-700 line-clamp-2 leading-relaxed">
                            {card.damage_type}
                          </p>
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-400 italic px-1">
                          لا يوجد عطل مسجل (فحص روتيني / صيانة)
                        </div>
                      )}
                    </div>

                    {/* Card Action Buttons (Bottom) */}
                    <div className="p-3 sm:p-3.5 bg-slate-50/90 border-t border-slate-100 flex items-center gap-2">
                      {/* Select & Edit Maintenance button */}
                      <button
                        type="button"
                        onClick={() => {
                          if (isSelected) {
                            setSelectedCardId("");
                            loadedCardIdRef.current = "";
                            isDirtyRef.current = false;
                          } else {
                            setSelectedCardId(card.id);
                            isDirtyRef.current = false;
                            setTimeout(() => {
                              const formEl = document.getElementById("active-maintenance-editor");
                              if (formEl) {
                                formEl.scrollIntoView({ behavior: "smooth", block: "start" });
                              }
                            }, 100);
                          }
                        }}
                        className={`flex-1 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl text-xs font-black transition cursor-pointer shadow-xs min-h-[42px] ${
                          isSelected
                            ? "bg-blue-600 text-white ring-2 ring-blue-500/40"
                            : "bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white active:scale-[0.98]"
                        }`}
                        title="اختيار المركبة لتسجيل وتعديل الصيانة"
                      >
                        <Wrench className="w-3.5 h-3.5" />
                        <span>{isSelected ? "محددة بالأسفل ✓" : "تسجيل / تعديل الصيانة"}</span>
                      </button>

                      {/* Transfer Vehicle from Workshop to Parking Lot */}
                      <button
                        type="button"
                        onClick={() => handleTransferToParking(card)}
                        disabled={isTransferring}
                        className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white rounded-xl text-xs font-black transition cursor-pointer shadow-xs disabled:opacity-50 min-h-[42px] active:scale-[0.98]"
                        title="نقل المركبة من الورشة إلى موقف المركبات والحظيرة"
                      >
                        {isTransferring ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <Warehouse className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">نقل للموقف</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Selected Vehicle Active Maintenance Form */}
        {selectedCardId && selectedCard && (
          <div id="active-maintenance-editor" className="mt-8 pt-6 border-t-2 border-blue-100 space-y-6 animate-fadeIn">
            {/* Active Card Notification Banner */}
            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4 shadow-2xs">
              <div className="flex items-center gap-3">
                <div className="bg-blue-600 text-white p-3 rounded-xl shadow-xs shrink-0">
                  <Wrench className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-black text-blue-900 bg-white px-2.5 py-0.5 rounded-lg border border-blue-200 shadow-2xs">
                      {selectedCard.id}
                    </span>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs font-bold text-slate-700">
                        المركبة: <strong className="text-slate-900 text-sm font-mono">{selectedCard.vehicle_id || "بدون"}</strong>
                      </span>
                      {(selectedCard.vehicle_model || (selectedCard.vehicle_id && vehicleSpecs[selectedCard.vehicle_id]?.model)) && (
                        <span className="text-[10px] font-bold bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded border border-blue-200">
                          {selectedCard.vehicle_model || (selectedCard.vehicle_id && vehicleSpecs[selectedCard.vehicle_id]?.model)}
                        </span>
                      )}
                      {(selectedCard.vehicle_wheel_config || (selectedCard.vehicle_id && vehicleSpecs[selectedCard.vehicle_id]?.wheel_config)) && (
                        <span className="text-[10px] font-black bg-slate-200 text-slate-800 px-1.5 py-0.5 rounded border border-slate-300 font-mono" dir="ltr">
                          {selectedCard.vehicle_wheel_config || (selectedCard.vehicle_id && vehicleSpecs[selectedCard.vehicle_id]?.wheel_config)}
                        </span>
                      )}
                    </div>
                    {selectedCard.trailer_id && selectedCard.trailer_id !== "—" && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold text-purple-900 bg-purple-50 px-2.5 py-0.5 rounded-lg border border-purple-200">
                          مقطورة: {selectedCard.trailer_id}
                        </span>
                        {(selectedCard.trailer_type || (selectedCard.trailer_id && trailerSpecs[selectedCard.trailer_id]?.type)) && (
                          <span className="text-[10px] font-bold bg-purple-100 text-purple-800 px-1.5 py-0.5 rounded border border-purple-200">
                            {selectedCard.trailer_type || (selectedCard.trailer_id && trailerSpecs[selectedCard.trailer_id]?.type)}
                          </span>
                        )}
                        {(selectedCard.trailer_wheel_config || (selectedCard.trailer_id && trailerSpecs[selectedCard.trailer_id]?.axles)) && (
                          <span className="text-[10px] font-bold bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded border border-slate-300">
                            {selectedCard.trailer_wheel_config || (selectedCard.trailer_id && trailerSpecs[selectedCard.trailer_id]?.axles)}
                          </span>
                        )}
                      </div>
                    )}
                    <span className="text-xs text-slate-600">
                      السائق: <strong className="text-slate-900">{selectedCard.driver_name}</strong>
                    </span>
                  </div>
                  <p className="text-[11px] text-blue-700 mt-1">
                    أنت الآن تقوم بتحرير تشخيص وفحوصات الصيانة لهذه المركبة داخل الورشة الفنية
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end md:self-auto shrink-0">
                {/* Transfer selected card to parking lot */}
                <button
                  type="button"
                  onClick={() => handleTransferToParking(selectedCard)}
                  disabled={transferringId === selectedCard.id}
                  className="flex items-center gap-1.5 px-3 py-2 bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white rounded-xl text-xs font-bold transition shadow-2xs cursor-pointer active:scale-95"
                  title="نقل هذه المركبة المحددة إلى موقف المركبات والحظيرة"
                >
                  <Warehouse className="w-3.5 h-3.5" />
                  <span>نقل المركبة لموقف السيارات</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedCardId("");
                    isDirtyRef.current = false;
                  }}
                  className="px-3 py-2 bg-white hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold border border-slate-300 transition cursor-pointer shadow-2xs"
                  title="إلغاء التحديد وإخفاء النموذج"
                >
                  إلغاء التحديد ✕
                </button>
              </div>
            </div>

            <form onSubmit={handleSave} className="space-y-6">
              {errorWord && (
                <div className="bg-rose-50 border-r-4 border-rose-500 text-rose-800 p-3 sm:p-4 rounded-xl text-xs font-bold">
                  {errorWord}
                </div>
              )}

              {successWord && (
                <div className="bg-emerald-50 border-r-4 border-emerald-500 text-emerald-800 p-3 sm:p-4 rounded-xl text-xs font-bold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{successWord}</span>
                </div>
              )}

              {/* General Technical Diagnosis */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-slate-500 uppercase tracking-wide flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span>تشخيص الميكانيكي الفني العام للمركبة (General Diagnosis)</span>
                </label>
                <textarea
                  id="diagnosis_input"
                  rows={2}
                  value={diagnosis}
                  onChange={(e) => {
                    setDiagnosis(e.target.value);
                    isDirtyRef.current = true;
                  }}
                  placeholder="صف بالتفصيل نتائج الفحص وتحديد المشكلة العامة بدقة..."
                  className="w-full px-3.5 sm:px-4 py-2 sm:py-2.5 bg-white border border-slate-200 rounded-lg focus:border-blue-500 focus:outline-none transition-all text-slate-800 font-medium text-xs sm:text-sm"
                />
              </div>

              {/* Dynamic Repairs Section */}
              <div className="space-y-4 pt-4 border-t border-slate-100">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                      <Hammer className="w-4 h-4 text-yellow-500 shrink-0" />
                      <span>أعمال وإجراءات إصلاح الأعطال (Defects & Repair Actions Taken)</span>
                    </h3>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      يمكنك إضافة عطب واحد أو أكثر وتحديد الفنيين المشاركين المباشرين في إصلاح العطب المعين
                    </p>
                  </div>
                  
                  <button
                    type="button"
                    onClick={() => {
                      isDirtyRef.current = true;
                      setRepairs(prev => [
                        ...prev,
                        { id: `rep_${Date.now()}_${Math.random()}`, description: "", workers: [] }
                      ]);
                    }}
                    className="self-start sm:self-auto flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold px-3 py-2 rounded-lg text-xs transition active:scale-95 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>إضافة عطب جديد</span>
                  </button>
                </div>

                <div className="space-y-4">
                  {repairs.map((repair, index) => {
                    const allAvailableWorkers = Array.from(new Set([...defaultWorkers, ...tempCustomWorkers]));
                    
                    return (
                      <div key={repair.id} className="p-4 bg-slate-50/70 border border-slate-200 rounded-xl space-y-4 relative">
                        {/* Header / Indicator */}
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-blue-700 bg-blue-50 border border-blue-100 px-2.5 py-0.5 rounded-md">
                            العطب رقم {index + 1}
                          </span>

                          {repairs.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                isDirtyRef.current = true;
                                setRepairs(prev => prev.filter(r => r.id !== repair.id));
                              }}
                              className="text-rose-600 hover:bg-rose-50 p-1.5 rounded-lg transition cursor-pointer"
                              title="إزالة هذا العطب"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        {/* Repair action description */}
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold text-slate-600">
                            وصف العطب والإجراء المتخذ لإصلاحه:
                          </label>
                          <textarea
                            rows={2}
                            value={repair.description}
                            onChange={(e) => {
                              isDirtyRef.current = true;
                              const val = e.target.value;
                              setRepairs(prev => prev.map(r => r.id === repair.id ? { ...r, description: val } : r));
                            }}
                            placeholder="مثال: تبديل بوجيهات وفحص الدارة الكهربائية، معالجة تهريب زيت المحرك..."
                            className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-lg focus:border-blue-500 focus:outline-none transition-all text-slate-800 text-xs sm:text-sm font-medium"
                          />
                        </div>

                        {/* Assign Workers specifically for THIS defect */}
                        <div className="space-y-2 pt-2 border-t border-slate-200/60">
                          <div className="flex items-center justify-between">
                            <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                              <span>العمال الفنيون المنفذون لهذا العطب تحديداً:</span>
                              <span className="text-rose-500 text-xs">*</span>
                            </label>
                            <span className="text-[10px] text-slate-400">
                              (تم تحديد: {repair.workers.length} فنيين)
                            </span>
                          </div>

                          {/* Selected Workers Badges */}
                          {repair.workers.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 p-2 bg-white rounded-lg border border-slate-200">
                              {repair.workers.map(w => (
                                <span
                                  key={w}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 border border-blue-200 text-blue-800 rounded-md text-xs font-bold"
                                >
                                  <span>{w}</span>
                                  {workerPhones[w] && (
                                    <span className="text-[10px] text-slate-400 font-mono">({workerPhones[w]})</span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      isDirtyRef.current = true;
                                      setRepairs(prev => prev.map(r => {
                                        if (r.id === repair.id) {
                                          return { ...r, workers: r.workers.filter(item => item !== w) };
                                        }
                                        return r;
                                      }));
                                    }}
                                    className="text-blue-400 hover:text-rose-600 mr-1 p-0.5 rounded cursor-pointer"
                                  >
                                    ✕
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Workers Selection Checklist */}
                          <div className="space-y-2">
                            <span className="text-[10px] font-bold text-slate-400 block">
                              انقر لاختيار الفنيين المشاركين:
                            </span>
                            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto p-1">
                              {allAvailableWorkers.map((worker) => {
                                const isChecked = repair.workers.includes(worker);
                                return (
                                  <button
                                    key={worker}
                                    type="button"
                                    onClick={() => {
                                      isDirtyRef.current = true;
                                      setRepairs(prev => prev.map(r => {
                                        if (r.id === repair.id) {
                                          const nextWorkers = isChecked
                                            ? r.workers.filter(w => w !== worker)
                                            : [...r.workers, worker];
                                          return { ...r, workers: nextWorkers };
                                        }
                                        return r;
                                      }));
                                    }}
                                    className={`px-2.5 py-1 rounded-md text-xs font-semibold border transition cursor-pointer flex items-center gap-1 ${
                                      isChecked
                                        ? "bg-blue-600 text-white border-blue-600 shadow-2xs"
                                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                                    }`}
                                  >
                                    <span>{isChecked ? "✓ " : "+ "}{worker}</span>
                                    {workerPhones[worker] && (
                                      <span className={`text-[10px] ${isChecked ? 'text-blue-100' : 'text-slate-400'}`}>
                                        📞
                                      </span>
                                    )}
                                  </button>
                                );
                              })}
                            </div>

                            {/* Add Custom Technical Worker */}
                            <div className="pt-2">
                              <div className="flex items-center gap-2 max-w-sm">
                                <input
                                  id={`custom_worker_add_${repair.id}`}
                                  type="text"
                                  placeholder="إضافة اسم فني يدوي جديد..."
                                  className="flex-1 px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg text-xs"
                                  onKeyDown={(e) => {
                                    if (e.key === "Enter") {
                                      e.preventDefault();
                                      const val = (e.target as HTMLInputElement).value.trim();
                                      if (val) {
                                        isDirtyRef.current = true;
                                        if (!tempCustomWorkers.includes(val) && !defaultWorkers.includes(val)) {
                                          setTempCustomWorkers(prev => [...prev, val]);
                                        }
                                        setRepairs(prev => prev.map(r => {
                                          if (r.id === repair.id && !r.workers.includes(val)) {
                                            return { ...r, workers: [...r.workers, val] };
                                          }
                                          return r;
                                        }));
                                        (e.target as HTMLInputElement).value = "";
                                      }
                                    }
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const el = document.getElementById(`custom_worker_add_${repair.id}`) as HTMLInputElement;
                                    if (el) {
                                      const val = el.value.trim();
                                      if (val) {
                                        isDirtyRef.current = true;
                                        if (!tempCustomWorkers.includes(val) && !defaultWorkers.includes(val)) {
                                          setTempCustomWorkers(prev => [...prev, val]);
                                        }
                                        setRepairs(prev => prev.map(r => {
                                          if (r.id === repair.id && !r.workers.includes(val)) {
                                            return { ...r, workers: [...r.workers, val] };
                                          }
                                          return r;
                                        }));
                                        el.value = "";
                                      }
                                    }
                                  }}
                                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer"
                                >
                                  + إضافة
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    isDirtyRef.current = true;
                    setRepairs(prev => [
                      ...prev,
                      { id: `rep_${Date.now()}_${Math.random()}`, description: "", workers: [] }
                    ]);
                  }}
                  className="w-full py-3.5 border-2 border-dashed border-slate-200 rounded-xl text-center text-slate-500 hover:border-blue-500 hover:text-blue-600 transition flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm font-bold bg-white"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة عطب وإجراء إصلاح آخر (Add Defect / Repair Action)</span>
                </button>
              </div>

              {/* Replaced Parts Section */}
              <div className="space-y-4 pt-4 border-t border-slate-100">
                <div className="space-y-4 bg-slate-50 border border-slate-200/60 p-4 rounded-xl">
                  <div className="flex items-center justify-between border-b border-slate-200/80 pb-2">
                    <label className="text-xs font-extrabold text-slate-700 uppercase tracking-wide flex items-center gap-1">
                      <span>قطع الغيار المستبدلة (Replaced Parts)</span>
                    </label>
                    <span className="text-[10px] text-slate-500 font-bold bg-slate-200/50 px-2 py-0.5 rounded-full">
                      {partsList.length} قطع مسجلة
                    </span>
                  </div>

                  {/* Add new part row inputs */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 bg-white p-3 rounded-lg border border-slate-200/40 shadow-sm">
                    <div className="sm:col-span-5 space-y-1">
                      <label className="text-[10px] font-bold text-slate-400">اسم قطعة الغيار</label>
                      <input
                        type="text"
                        value={newPartName}
                        onChange={(e) => {
                          isDirtyRef.current = true;
                          setNewPartName(e.target.value);
                        }}
                        placeholder="مثلاً: فلتر زيت، سفايف أمامية..."
                        className="w-full px-3 py-1.5 bg-slate-50 hover:bg-slate-50/50 focus:bg-white border border-slate-200 rounded-md focus:border-blue-500 focus:outline-none transition-all text-slate-800 text-xs font-semibold"
                      />
                    </div>
                    <div className="sm:col-span-3 space-y-1">
                      <label className="text-[10px] font-bold text-slate-400">التركيب في</label>
                      <select
                        value={newPartTarget}
                        onChange={(e) => {
                          isDirtyRef.current = true;
                          setNewPartTarget(e.target.value as 'vehicle' | 'trailer');
                        }}
                        className="w-full px-3 py-1.5 bg-slate-50 hover:bg-slate-50/50 focus:bg-white border border-slate-200 rounded-md focus:border-blue-500 focus:outline-none transition-all text-slate-800 text-xs font-bold"
                      >
                        <option value="vehicle">المركبة (الشاحنة)</option>
                        <option value="trailer">المقطورة</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2 space-y-1">
                      <label className="text-[10px] font-bold text-slate-400">تاريخ الاستبدال</label>
                      <input
                        type="date"
                        value={newPartDate}
                        onChange={(e) => {
                          isDirtyRef.current = true;
                          setNewPartDate(e.target.value);
                        }}
                        className="w-full px-3 py-1.5 bg-slate-50 hover:bg-slate-50/50 focus:bg-white border border-slate-200 rounded-md focus:border-blue-500 focus:outline-none transition-all text-slate-800 text-xs font-semibold"
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-end">
                      <button
                        type="button"
                        onClick={() => {
                          if (!newPartName.trim()) return;
                          isDirtyRef.current = true;
                          const newItem: PartItem = {
                            id: `part_${Date.now()}_${Math.random()}`,
                            name: newPartName.trim(),
                            date: newPartDate,
                            target: newPartTarget
                          };
                          setPartsList(prev => [...prev, newItem]);
                          setNewPartName("");
                        }}
                        className="w-full py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-md text-xs font-extrabold cursor-pointer transition active:scale-95 flex items-center justify-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>إضافة</span>
                      </button>
                    </div>
                  </div>

                  {/* Installed parts list */}
                  {partsList.length > 0 ? (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                      {partsList.map((part, index) => (
                        <div
                          key={part.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white px-3 py-2 border border-slate-200 rounded-lg text-xs hover:border-slate-300 transition"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold bg-slate-100 text-slate-500 w-5 h-5 rounded-full flex items-center justify-center shrink-0">
                              {index + 1}
                            </span>
                            <span className="font-bold text-slate-800">{part.name}</span>
                          </div>
                          
                          <div className="flex items-center gap-2 self-end sm:self-auto">
                            <select
                              value={part.target || "vehicle"}
                              onChange={(e) => {
                                isDirtyRef.current = true;
                                const val = e.target.value as 'vehicle' | 'trailer';
                                setPartsList(prev => prev.map(p => p.id === part.id ? { ...p, target: val } : p));
                              }}
                              className="px-2 py-1 bg-slate-50 border border-slate-200 rounded text-[11px] text-slate-600 hover:bg-white focus:outline-none focus:border-blue-500 font-bold"
                            >
                              <option value="vehicle">المركبة</option>
                              <option value="trailer">المقطورة</option>
                            </select>
                            <input
                              type="date"
                              value={part.date}
                              onChange={(e) => {
                                isDirtyRef.current = true;
                                const updatedVal = e.target.value;
                                setPartsList(prev => prev.map(p => p.id === part.id ? { ...p, date: updatedVal } : p));
                              }}
                              className="px-2 py-1 bg-slate-50 border border-slate-200 rounded text-[11px] text-slate-500 hover:bg-white focus:bg-white focus:outline-none focus:border-blue-500 font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                isDirtyRef.current = true;
                                setPartsList(prev => prev.filter(p => p.id !== part.id));
                              }}
                              className="text-rose-500 hover:text-rose-700 hover:bg-rose-50 p-1 rounded transition shrink-0 cursor-pointer"
                              title="إزالة القطعة"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-center py-4 bg-white border border-dashed border-slate-200 rounded-lg text-slate-400 text-xs font-semibold">
                      لم يتم تسجيل أي قطع غيار مستبدلة بعد. استخدم النموذج أعلاه للإضافة.
                    </div>
                  )}
                </div>
              </div>

              {/* Submit Save Button */}
              <button
                id="btn_submit_maintenance"
                type="submit"
                disabled={isLoading}
                className="w-full flex items-center justify-center gap-2 bg-yellow-500 hover:bg-yellow-600 text-slate-900 font-black py-3 px-6 rounded-xl transition-all cursor-pointer shadow-xs hover:shadow-sm active:scale-[0.99] disabled:opacity-50 text-xs sm:text-sm"
              >
                {isLoading ? (
                  <span className="flex items-center gap-2">
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>جاري حفظ البيانات...</span>
                  </span>
                ) : (
                  <>
                    <Wrench className="w-4 h-4" />
                    <span>حفظ تفاصيل الصيانة والتحديث</span>
                  </>
                )}
              </button>
            </form>
          </div>
        )}
      </div>

      {/* Card Details Modal Dialog */}
      {modalCard && (
        <div 
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 animate-fadeIn"
          onClick={() => setModalCard(null)}
        >
          <div 
            className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-lg w-full overflow-hidden text-right flex flex-col max-h-[90vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="bg-blue-600 text-white p-2 rounded-xl">
                  <Truck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm sm:text-base">
                    بطاقة الصيانة الفنية: {modalCard.id}
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    تاريخ الدخول: {formatDateTime(modalCard.date_in)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setModalCard(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200 rounded-lg transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3 bg-slate-50 p-3 rounded-xl border border-slate-200">
                <div>
                  <span className="text-slate-400 block text-[10px] font-bold mb-0.5">رقم الشاحنة ومواصفاتها</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-extrabold text-slate-900 font-mono text-sm">{modalCard.vehicle_id || "—"}</span>
                    {(modalCard.vehicle_model || (modalCard.vehicle_id && vehicleSpecs[modalCard.vehicle_id]?.model)) && (
                      <span className="text-[10px] font-bold bg-blue-100 text-blue-800 px-1.5 py-0.2 rounded border border-blue-200">
                        {modalCard.vehicle_model || (modalCard.vehicle_id && vehicleSpecs[modalCard.vehicle_id]?.model)}
                      </span>
                    )}
                    {(modalCard.vehicle_wheel_config || (modalCard.vehicle_id && vehicleSpecs[modalCard.vehicle_id]?.wheel_config)) && (
                      <span className="text-[10px] font-black bg-slate-200 text-slate-800 px-1.5 py-0.2 rounded border border-slate-300 font-mono" dir="ltr">
                        {modalCard.vehicle_wheel_config || (modalCard.vehicle_id && vehicleSpecs[modalCard.vehicle_id]?.wheel_config)}
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] font-bold mb-0.5">المقطورة ومواصفاتها</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-bold text-purple-900 font-mono">{modalCard.trailer_id || "—"}</span>
                    {(modalCard.trailer_type || (modalCard.trailer_id && trailerSpecs[modalCard.trailer_id]?.type)) && (
                      <span className="text-[10px] font-bold bg-purple-100 text-purple-800 px-1.5 py-0.2 rounded border border-purple-200">
                        {modalCard.trailer_type || (modalCard.trailer_id && trailerSpecs[modalCard.trailer_id]?.type)}
                      </span>
                    )}
                    {(modalCard.trailer_wheel_config || (modalCard.trailer_id && trailerSpecs[modalCard.trailer_id]?.axles)) && (
                      <span className="text-[10px] font-bold bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded border border-slate-300">
                        {modalCard.trailer_wheel_config || (modalCard.trailer_id && trailerSpecs[modalCard.trailer_id]?.axles)}
                      </span>
                    )}
                  </div>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] font-bold">اسم السائق</span>
                  <span className="font-bold text-slate-800">{modalCard.driver_name || "—"}</span>
                </div>
                <div>
                  <span className="text-slate-400 block text-[10px] font-bold">الموقع الحالي</span>
                  <span className="font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 inline-block">
                    الورشة الفنية
                  </span>
                </div>
              </div>

              {modalCard.damage_type && (
                <div className="space-y-1">
                  <span className="text-slate-400 font-bold block text-[10px]">العطب المشتكى منه:</span>
                  <p className="bg-amber-50 p-3 rounded-xl border border-amber-200 text-slate-800 leading-relaxed">
                    {modalCard.damage_type}
                  </p>
                </div>
              )}

              {modalCard.diagnosis && (
                <div className="space-y-1">
                  <span className="text-slate-400 font-bold block text-[10px]">تشخيص الميكانيكي:</span>
                  <p className="bg-blue-50 p-3 rounded-xl border border-blue-200 text-slate-800 leading-relaxed">
                    {modalCard.diagnosis}
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3.5 sm:p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedCardId(modalCard.id);
                  setModalCard(null);
                  setTimeout(() => {
                    const formEl = document.getElementById("active-maintenance-editor");
                    if (formEl) formEl.scrollIntoView({ behavior: "smooth", block: "start" });
                  }, 100);
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition shadow-2xs cursor-pointer flex items-center gap-1.5"
              >
                <Wrench className="w-3.5 h-3.5" />
                <span>تحرير صيانة هذه المركبة</span>
              </button>

              <button
                type="button"
                onClick={() => setModalCard(null)}
                className="px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold border border-slate-200 transition cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
