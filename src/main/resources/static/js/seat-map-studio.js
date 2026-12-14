// ====================================================================
// VISUAL SEAT MAP STUDIO & TICKET TIERS BUILDER (ORGANIZER)
// ====================================================================

class SeatMapStudioManager {
    constructor(options) {
        this.prefix = options.prefix || 'create';
        this.mountId = options.mountId;
        this.maxAttendeesInputId = options.maxAttendeesInputId || null;
        this.mode = 'NONE'; // NONE | GRID | CUSTOM
        this.maxTicketsPerUser = 6;
        this.ticketTypes = [
            { code: 'TIER_1', name: 'VIP', price: 250000, isFree: false, color: '#f59e0b', quota: 30, minQtyPerOrder: 1, maxQtyPerOrder: 6, description: 'Vị trí đẹp gần sân khấu' },
            { code: 'TIER_2', name: 'STANDARD', price: 100000, isFree: false, color: '#3b82f6', quota: 50, minQtyPerOrder: 1, maxQtyPerOrder: 6, description: 'Vé tiêu chuẩn' }
        ];
        this.customConfig = {
            viewportWidth: 1200,
            viewportHeight: 800,
            backgroundUrl: '',
            sections: []
        };
        this.gridRows = 5;
        this.gridCols = 10;

        this.selectedSectionIdx = -1;
        this.selectedSeatKeys = new Set();
        this.activeTool = 'SELECT'; // SELECT | MARQUEE | BLOCK | DELETE_SEAT | PAINT_TIER
        this.paintTierCode = 'TIER_1';
        this.cam = { x: 40, y: 20, k: 0.78 };
        this.dragState = null;

        this.mountEl = document.getElementById(this.mountId);
        this.ensureStudioModal();
        this.renderMount();
    }

    ensureStudioModal() {
        if (document.getElementById('qlsk-seatmap-studio-overlay')) return;
        const overlay = document.createElement('div');
        overlay.id = 'qlsk-seatmap-studio-overlay';
        overlay.className = 'studio-overlay';
        overlay.innerHTML = `
            <div class="studio-topbar">
                <div style="display:flex; align-items:center; gap:0.75rem;">
                    <strong style="font-size:1rem; color:#2dc275;"><i class="fa-solid fa-vector-square"></i> Visual Seat Map Studio</strong>
                    <span id="studio-capacity-badge" style="background:#1e293b; border:1px solid #334155; padding:0.25rem 0.65rem; border-radius:999px; font-size:0.8rem;">0 chỗ</span>
                </div>
                <div class="studio-toolbar">
                    <button type="button" class="studio-btn" data-tool="SELECT"><i class="fa-solid fa-arrow-pointer"></i> Di chuyển / Chọn</button>
                    <button type="button" class="studio-btn" data-tool="MARQUEE"><i class="fa-regular fa-object-group"></i> Quét vùng ghế</button>
                    <button type="button" class="studio-btn" data-tool="PAINT_TIER"><i class="fa-solid fa-fill-drip"></i> Tô hạng vé</button>
                    <button type="button" class="studio-btn" data-tool="BLOCK"><i class="fa-solid fa-ban"></i> Khóa/Mở ghế</button>
                    <button type="button" class="studio-btn" data-tool="DELETE_SEAT"><i class="fa-solid fa-eraser"></i> Xóa ghế (tạo lối đi)</button>
                </div>
                <div style="display:flex; gap:0.5rem;">
                    <button type="button" class="studio-btn" id="studio-cancel-btn">Đóng</button>
                    <button type="button" class="studio-btn primary" id="studio-save-btn"><i class="fa-solid fa-check"></i> Áp Dụng Sơ Đồ</button>
                </div>
            </div>
            <div class="studio-workspace">
                <div class="studio-canvas-wrap">
                    <canvas id="studio-canvas"></canvas>
                    <div class="studio-floating-help">
                        Cuộn chuột: Zoom • Kéo nền / Shift+Kéo: Di chuyển bản đồ • Click chọn khối để kéo & chỉnh thông số bên phải
                    </div>
                </div>
                <aside class="studio-inspector">
                    <div class="studio-panel-card">
                        <h4>Mẫu khởi tạo nhanh</h4>
                        <div style="display:grid; gap:0.4rem;">
                            <button type="button" class="studio-btn" id="tpl-theater"><i class="fa-solid fa-masks-theater"></i> Nhà hát cánh cung</button>
                            <button type="button" class="studio-btn" id="tpl-concert"><i class="fa-solid fa-music"></i> Concert (Sân khấu T + Khu đứng + Khán đài)</button>
                            <button type="button" class="studio-btn" id="tpl-workshop"><i class="fa-solid fa-chalkboard-user"></i> Hội trường tiêu chuẩn</button>
                        </div>
                    </div>

                    <div class="studio-panel-card">
                        <h4>Thêm phần tử mới</h4>
                        <div style="display:grid; gap:0.4rem;">
                            <button type="button" class="studio-btn" id="add-sec-stage">+ Sân khấu (Stage)</button>
                            <button type="button" class="studio-btn" id="add-sec-seated">+ Khối ghế ngồi (Seated)</button>
                            <button type="button" class="studio-btn" id="add-sec-standing">+ Khu vực đứng GA (Standing)</button>
                            <label class="studio-btn" style="justify-content:center;">
                                <i class="fa-solid fa-file-import"></i> Import hình khối từ SVG
                                <input type="file" id="studio-svg-import" accept=".svg" style="display:none;">
                            </label>
                        </div>
                    </div>

                    <div class="studio-panel-card" id="studio-paint-card" style="display:none;">
                        <h4>Hạng vé đang chọn để tô</h4>
                        <div class="studio-field">
                            <select id="studio-paint-tier-select"></select>
                        </div>
                        <button type="button" class="studio-btn primary" id="studio-apply-selected-tier" style="width:100%; justify-content:center;">Gán cho ghế đã quét</button>
                    </div>

                    <div class="studio-panel-card" id="studio-section-inspector">
                        <h4>Thuộc tính phân khu</h4>
                        <div id="studio-inspector-body" style="font-size:0.82rem; color:#94a3b8;">Chọn một phân khu trên Canvas để chỉnh sửa.</div>
                    </div>
                </aside>
            </div>
        `;
        document.body.appendChild(overlay);
    }

    loadFromEvent(eventDto, seatMapDto) {
        if (!eventDto) return;
        this.mode = eventDto.seatMapMode || (eventDto.hasSeatMap ? 'GRID' : 'NONE');
        this.maxTicketsPerUser = eventDto.maxTicketsPerUser || 6;
        this.gridRows = eventDto.seatRows || 5;
        this.gridCols = eventDto.seatCols || 10;

        if (eventDto.ticketTypes && eventDto.ticketTypes.length > 0) {
            this.ticketTypes = eventDto.ticketTypes.map((t, idx) => ({
                id: t.id,
                code: t.code || `TIER_${idx + 1}`,
                name: t.name,
                price: Number(t.price || 0),
                isFree: Boolean(t.isFree) || Number(t.price || 0) === 0,
                color: t.color || '#3b82f6',
                quota: Number(t.quota || 0),
                minQtyPerOrder: Number(t.minQtyPerOrder || 1),
                maxQtyPerOrder: Number(t.maxQtyPerOrder || 6),
                saleStartTime: t.saleStartTime ? t.saleStartTime.slice(0, 16) : '',
                saleEndTime: t.saleEndTime ? t.saleEndTime.slice(0, 16) : '',
                description: t.description || ''
            }));
        }

        if (seatMapDto && seatMapDto.sections && seatMapDto.sections.length > 0 && this.mode === 'CUSTOM') {
            const seatsBySec = new Map();
            (seatMapDto.seats || []).forEach(s => {
                if (!seatsBySec.has(s.sectionId)) seatsBySec.set(s.sectionId, []);
                seatsBySec.get(s.sectionId).push({
                    seatCode: s.seatCode,
                    rowLabel: s.rowLabel,
                    seatLabel: s.seatLabel,
                    seatRow: s.seatRow,
                    seatCol: s.seatCol,
                    posX: s.posX,
                    posY: s.posY,
                    radius: s.radius || 13,
                    angle: s.angle || 0,
                    ticketTypeCode: this.findTierCodeById(s.ticketTypeId) || this.findTierCodeById(seatMapDto.sections.find(x => x.id === s.sectionId)?.ticketTypeId),
                    status: s.status === 'BLOCKED' ? 'BLOCKED' : 'AVAILABLE'
                });
            });

            this.customConfig = {
                viewportWidth: seatMapDto.viewportWidth || 1200,
                viewportHeight: seatMapDto.viewportHeight || 800,
                backgroundUrl: seatMapDto.backgroundUrl || '',
                sections: seatMapDto.sections.map(sec => ({
                    code: sec.code,
                    name: sec.name,
                    sectionType: sec.sectionType,
                    shapeType: sec.shapeType || 'RECT',
                    ticketTypeCode: sec.ticketTypeCode || this.findTierCodeById(sec.ticketTypeId),
                    posX: sec.posX || 100,
                    posY: sec.posY || 100,
                    width: sec.width || 240,
                    height: sec.height || 140,
                    rotation: sec.rotation || 0,
                    curveAngle: sec.curveAngle || 0,
                    svgPath: sec.svgPath || '',
                    fillColor: sec.fillColor || '#334155',
                    capacity: sec.capacity || 0,
                    rowCount: sec.rowCount || 4,
                    colCount: sec.colCount || 8,
                    rowGap: sec.rowGap || 36,
                    seatGap: sec.seatGap || 34,
                    rowPrefix: sec.rowPrefix || '',
                    numberingRule: sec.numberingRule || 'L_TO_R',
                    seats: seatsBySec.get(sec.id) || []
                }))
            };
        }

        this.renderMount();
    }

    findTierCodeById(id) {
        const found = this.ticketTypes.find(t => t.id === id);
        return found ? found.code : (this.ticketTypes[0]?.code || 'TIER_1');
    }

    renderMount() {
        if (!this.mountEl) return;
        const tiersHtml = this.ticketTypes.map((t, idx) => `
            <div class="tier-row-card" data-tier-idx="${idx}">
                <div>
                    <span class="tier-mini-label">Màu</span>
                    <input type="color" class="tier-color-input" value="${t.color || '#3b82f6'}" data-field="color">
                </div>
                <div>
                    <span class="tier-mini-label">Tên hạng vé *</span>
                    <input type="text" class="tier-mini-input" value="${this.escapeAttr(t.name)}" placeholder="VD: VVIP, CAT 1" data-field="name">
                </div>
                <div>
                    <span class="tier-mini-label">Giá vé (VNĐ)</span>
                    <div style="display:flex; gap:0.35rem; align-items:center;">
                        <input type="number" class="tier-mini-input" value="${t.isFree ? 0 : t.price}" min="0" step="1000" ${t.isFree ? 'disabled' : ''} data-field="price">
                        <label style="font-size:0.74rem; white-space:nowrap; display:flex; align-items:center; gap:2px; cursor:pointer;">
                            <input type="checkbox" ${t.isFree ? 'checked' : ''} data-field="isFree"> Free
                        </label>
                    </div>
                </div>
                <div>
                    <span class="tier-mini-label">Số lượng</span>
                    <input type="number" class="tier-mini-input" value="${t.quota}" min="0" ${this.mode === 'CUSTOM' ? 'readonly title="Tự động tính từ sơ đồ ghế"' : ''} data-field="quota">
                </div>
                <div>
                    <span class="tier-mini-label">Min / đơn</span>
                    <input type="number" class="tier-mini-input" value="${t.minQtyPerOrder || 1}" min="1" max="10" data-field="minQtyPerOrder">
                </div>
                <div>
                    <span class="tier-mini-label">Max / đơn</span>
                    <input type="number" class="tier-mini-input" value="${t.maxQtyPerOrder || 6}" min="1" max="20" data-field="maxQtyPerOrder">
                </div>
                <div style="display:flex; gap:0.3rem; align-items:flex-end; height:100%;">
                    <button type="button" class="btn btn-outline btn-sm" style="padding:0.35rem 0.55rem; color:#ef4444; border-color:#fecaca;" data-remove-tier="${idx}" ${this.ticketTypes.length <= 1 ? 'disabled' : ''} title="Xóa hạng vé">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </div>
            </div>
        `).join('');

        const totalCustomSeats = this.computeCustomCapacity();

        this.mountEl.innerHTML = `
            <div class="tiers-builder-box">
                <div class="tiers-header">
                    <div>
                        <strong style="font-size:0.95rem;"><i class="fa-solid fa-tags" style="color:var(--primary);"></i> 1. Cấu Hình Hạng Mục Vé & Giá Vé</strong>
                        <div style="font-size:0.8rem; color:var(--text-secondary);">Hỗ trợ nhiều hạng vé, giá khác nhau (SePay / VNPay) hoặc miễn phí, tối đa ${this.maxTicketsPerUser} vé/người.</div>
                    </div>
                    <div style="display:flex; gap:0.6rem; align-items:center;">
                        <label style="font-size:0.82rem; font-weight:600;">Tối đa vé/người:
                            <input type="number" id="${this.prefix}-maxTicketsPerUser" value="${this.maxTicketsPerUser}" min="1" max="20" style="width:60px; padding:0.3rem 0.45rem; border:1px solid #cbd5e1; border-radius:6px; margin-left:4px;">
                        </label>
                        <button type="button" class="btn btn-outline btn-sm" id="${this.prefix}-add-tier-btn">+ Thêm Hạng Vé</button>
                    </div>
                </div>
                <div id="${this.prefix}-tiers-list">${tiersHtml}</div>
            </div>

            <div class="tiers-builder-box" style="background:#f8fafc;">
                <strong style="font-size:0.95rem;"><i class="fa-solid fa-chair" style="color:var(--primary);"></i> 2. Kiểu Sơ Đồ Ghế Ngồi</strong>
                <div class="mode-pills">
                    <button type="button" class="mode-pill-btn ${this.mode === 'NONE' ? 'active' : ''}" data-mode="NONE">
                        <span class="mode-pill-title">Không dùng sơ đồ</span>
                        <span class="mode-pill-desc">Khách chọn số lượng theo từng hạng vé</span>
                    </button>
                    <button type="button" class="mode-pill-btn ${this.mode === 'GRID' ? 'active' : ''}" data-mode="GRID">
                        <span class="mode-pill-title">Lưới nhanh (Hàng x Cột)</span>
                        <span class="mode-pill-desc">Sinh nhanh ma trận ghế A1..Z30</span>
                    </button>
                    <button type="button" class="mode-pill-btn ${this.mode === 'CUSTOM' ? 'active' : ''}" data-mode="CUSTOM">
                        <span class="mode-pill-title">Sơ đồ Tùy chỉnh (Studio)</span>
                        <span class="mode-pill-desc">Vẽ sân khấu, khu đứng, ghế cong & lối đi</span>
                    </button>
                </div>

                <div id="${this.prefix}-grid-panel" style="display:${this.mode === 'GRID' ? 'grid' : 'none'}; grid-template-columns:1fr 1fr; gap:1rem; margin-top:1rem;">
                    <div class="form-group" style="margin:0;">
                        <label>Số hàng ghế (1 - 26)</label>
                        <input type="number" id="${this.prefix}-grid-rows" class="form-control" min="1" max="26" value="${this.gridRows}">
                    </div>
                    <div class="form-group" style="margin:0;">
                        <label>Số ghế mỗi hàng (1 - 30)</label>
                        <input type="number" id="${this.prefix}-grid-cols" class="form-control" min="1" max="30" value="${this.gridCols}">
                    </div>
                </div>

                <div id="${this.prefix}-custom-panel" style="display:${this.mode === 'CUSTOM' ? 'block' : 'none'};">
                    <div class="studio-summary-banner">
                        <div>
                            <div style="font-weight:700; font-size:0.92rem;">Sơ đồ tùy chỉnh: ${this.customConfig.sections.length} phân khu • Tổng ${totalCustomSeats} chỗ khả dụng</div>
                            <div style="font-size:0.78rem; color:#94a3b8;">Nhấn nút bên phải để mở trình thiết kế trực quan kéo thả như Ticketbox.</div>
                        </div>
                        <button type="button" class="btn btn-primary btn-sm" id="${this.prefix}-open-studio-btn">
                            <i class="fa-solid fa-pen-ruler"></i> Mở Visual Seat Map Studio
                        </button>
                    </div>
                </div>
            </div>
        `;

        this.bindMountEvents();
        this.syncMaxAttendeesField();
    }

    bindMountEvents() {
        this.mountEl.querySelectorAll('.tier-row-card').forEach(row => {
            const idx = parseInt(row.dataset.tierIdx, 10);
            row.querySelectorAll('input').forEach(inp => {
                inp.addEventListener('input', () => this.onTierFieldChange(idx, inp));
                inp.addEventListener('change', () => this.onTierFieldChange(idx, inp));
            });
        });
        this.mountEl.querySelectorAll('[data-remove-tier]').forEach(btn => {
            btn.addEventListener('click', () => {
                const idx = parseInt(btn.dataset.removeTier, 10);
                if (this.ticketTypes.length > 1) {
                    this.ticketTypes.splice(idx, 1);
                    this.renderMount();
                }
            });
        });

        const addBtn = document.getElementById(`${this.prefix}-add-tier-btn`);
        if (addBtn) {
            addBtn.addEventListener('click', () => {
                const n = this.ticketTypes.length + 1;
                const palette = ['#2dc275', '#f59e0b', '#ec4899', '#3b82f6', '#8b5cf6', '#ef4444', '#14b8a6'];
                this.ticketTypes.push({
                    code: `TIER_${Date.now().toString().slice(-4)}_${n}`,
                    name: `Hạng vé ${n}`,
                    price: 150000,
                    isFree: false,
                    color: palette[(n - 1) % palette.length],
                    quota: 30,
                    minQtyPerOrder: 1,
                    maxQtyPerOrder: 6,
                    description: ''
                });
                this.renderMount();
            });
        }

        const maxUserInp = document.getElementById(`${this.prefix}-maxTicketsPerUser`);
        if (maxUserInp) {
            maxUserInp.addEventListener('change', () => {
                this.maxTicketsPerUser = Math.max(1, parseInt(maxUserInp.value, 10) || 6);
            });
        }

        this.mountEl.querySelectorAll('[data-mode]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.mode = btn.dataset.mode;
                if (this.mode === 'CUSTOM' && this.customConfig.sections.length === 0) {
                    this.applyTemplate('THEATER');
                }
                this.renderMount();
            });
        });

        const gRows = document.getElementById(`${this.prefix}-grid-rows`);
        const gCols = document.getElementById(`${this.prefix}-grid-cols`);
        if (gRows) gRows.addEventListener('input', () => { this.gridRows = parseInt(gRows.value, 10) || 1; this.syncMaxAttendeesField(); });
        if (gCols) gCols.addEventListener('input', () => { this.gridCols = parseInt(gCols.value, 10) || 1; this.syncMaxAttendeesField(); });

        const openBtn = document.getElementById(`${this.prefix}-open-studio-btn`);
        if (openBtn) openBtn.addEventListener('click', () => this.openStudio());
    }

    onTierFieldChange(idx, inp) {
        const tier = this.ticketTypes[idx];
        const f = inp.dataset.field;
        if (!tier || !f) return;
        if (f === 'isFree') {
            tier.isFree = inp.checked;
            if (tier.isFree) tier.price = 0;
            this.renderMount();
            return;
        }
        if (f === 'price') tier.price = Math.max(0, Number(inp.value || 0));
        else if (f === 'quota') tier.quota = Math.max(0, parseInt(inp.value, 10) || 0);
        else if (f === 'minQtyPerOrder') tier.minQtyPerOrder = Math.max(1, parseInt(inp.value, 10) || 1);
        else if (f === 'maxQtyPerOrder') tier.maxQtyPerOrder = Math.max(1, parseInt(inp.value, 10) || 6);
        else tier[f] = inp.value;

        if (f === 'quota') this.syncMaxAttendeesField();
    }

    computeCustomCapacity() {
        let total = 0;
        for (const sec of this.customConfig.sections) {
            if (sec.sectionType === 'STANDING') {
                total += Math.max(0, Number(sec.capacity || 0));
            } else if (sec.sectionType === 'SEATED') {
                total += (sec.seats || []).filter(s => s.status !== 'BLOCKED').length;
            }
        }
        return total;
    }

    syncMaxAttendeesField() {
        if (!this.maxAttendeesInputId) return;
        const el = document.getElementById(this.maxAttendeesInputId);
        if (!el) return;
        if (this.mode === 'CUSTOM') {
            el.value = Math.max(1, this.computeCustomCapacity());
        } else if (this.mode === 'GRID') {
            el.value = Math.max(1, (this.gridRows || 1) * (this.gridCols || 1));
        } else {
            const sumQuota = this.ticketTypes.reduce((acc, t) => acc + Math.max(0, Number(t.quota || 0)), 0);
            if (sumQuota > 0) el.value = sumQuota;
        }
    }

    buildPayloadExtras() {
        const tierPayload = this.ticketTypes.map((t, idx) => ({
            code: t.code,
            name: (t.name || `Hạng ${idx + 1}`).trim(),
            price: t.isFree ? 0 : Number(t.price || 0),
            isFree: Boolean(t.isFree) || Number(t.price || 0) === 0,
            color: t.color || '#3b82f6',
            quota: Math.max(0, parseInt(t.quota, 10) || 0),
            minQtyPerOrder: Math.max(1, parseInt(t.minQtyPerOrder, 10) || 1),
            maxQtyPerOrder: Math.max(1, parseInt(t.maxQtyPerOrder, 10) || 6),
            description: t.description || '',
            sortOrder: idx
        }));

        if (this.mode === 'CUSTOM') {
            return {
                hasSeatMap: true,
                seatMapMode: 'CUSTOM',
                seatRows: 0,
                seatCols: 0,
                maxTicketsPerUser: this.maxTicketsPerUser,
                maxAttendees: Math.max(1, this.computeCustomCapacity()),
                ticketTypes: tierPayload,
                seatMapConfig: {
                    viewportWidth: this.customConfig.viewportWidth,
                    viewportHeight: this.customConfig.viewportHeight,
                    backgroundUrl: this.customConfig.backgroundUrl || null,
                    sections: this.customConfig.sections.map((sec, idx) => ({
                        code: sec.code,
                        name: sec.name,
                        sectionType: sec.sectionType,
                        shapeType: sec.shapeType || 'RECT',
                        ticketTypeCode: sec.ticketTypeCode || null,
                        posX: sec.posX,
                        posY: sec.posY,
                        width: sec.width,
                        height: sec.height,
                        rotation: sec.rotation || 0,
                        curveAngle: sec.curveAngle || 0,
                        svgPath: sec.svgPath || null,
                        fillColor: sec.fillColor || null,
                        capacity: sec.sectionType === 'STANDING' ? Math.max(1, parseInt(sec.capacity, 10) || 20) : 0,
                        rowCount: sec.rowCount || 0,
                        colCount: sec.colCount || 0,
                        rowGap: sec.rowGap || 36,
                        seatGap: sec.seatGap || 34,
                        rowPrefix: sec.rowPrefix || '',
                        numberingRule: sec.numberingRule || 'L_TO_R',
                        sortOrder: idx,
                        seats: sec.sectionType === 'SEATED' ? (sec.seats || []) : []
                    }))
                }
            };
        }

        if (this.mode === 'GRID') {
            return {
                hasSeatMap: true,
                seatMapMode: 'GRID',
                seatRows: this.gridRows,
                seatCols: this.gridCols,
                maxTicketsPerUser: this.maxTicketsPerUser,
                maxAttendees: Math.max(1, this.gridRows * this.gridCols),
                ticketTypes: tierPayload,
                seatMapConfig: null
            };
        }

        const totalQuota = tierPayload.reduce((acc, t) => acc + t.quota, 0);
        return {
            hasSeatMap: false,
            seatMapMode: 'NONE',
            seatRows: 0,
            seatCols: 0,
            maxTicketsPerUser: this.maxTicketsPerUser,
            maxAttendees: Math.max(1, totalQuota),
            ticketTypes: tierPayload,
            seatMapConfig: null
        };
    }

    // ==================== STUDIO CANVAS & TEMPLATES ====================

    applyTemplate(kind) {
        const t1 = this.ticketTypes[0]?.code || 'TIER_1';
        const t2 = this.ticketTypes[1]?.code || t1;
        this.customConfig.viewportWidth = 1200;
        this.customConfig.viewportHeight = 800;

        if (kind === 'THEATER') {
            this.customConfig.sections = [
                { code: 'STAGE', name: 'SÂN KHẤU CHÍNH', sectionType: 'STAGE', shapeType: 'ARC', posX: 340, posY: 45, width: 520, height: 90, rotation: 0, curveAngle: 0, fillColor: '#334155', seats: [] },
                this.makeSeatedSection('VIP_CENTER', 'Khu VIP Trung Tâm', t1, 290, 175, 620, 210, 0, 55, 4, 12, 'V-', 'ODD_EVEN'),
                this.makeSeatedSection('STD_CENTER', 'Khán Đài Tiêu Chuẩn', t2, 230, 425, 740, 260, 0, 35, 5, 16, 'S-', 'L_TO_R')
            ];
        } else if (kind === 'CONCERT') {
            this.customConfig.sections = [
                { code: 'STAGE_T', name: 'SÂN KHẤU CHỮ T', sectionType: 'STAGE', shapeType: 'STAGE_T', posX: 360, posY: 40, width: 480, height: 150, rotation: 0, curveAngle: 0, fillColor: '#334155', seats: [] },
                { code: 'FANZONE_L', name: 'FanZone Đứng Trái', sectionType: 'STANDING', shapeType: 'RECT', ticketTypeCode: t1, posX: 250, posY: 220, width: 280, height: 170, rotation: 0, curveAngle: 0, capacity: 80, seats: [] },
                { code: 'FANZONE_R', name: 'FanZone Đứng Phải', sectionType: 'STANDING', shapeType: 'RECT', ticketTypeCode: t1, posX: 670, posY: 220, width: 280, height: 170, rotation: 0, curveAngle: 0, capacity: 80, seats: [] },
                this.makeSeatedSection('CAT_LEFT', 'Khán Đài Trái', t2, 70, 420, 290, 250, -18, 0, 5, 6, 'L-', 'L_TO_R'),
                this.makeSeatedSection('CAT_MID', 'Khán Đài Giữa', t2, 410, 440, 380, 250, 0, 24, 5, 10, 'M-', 'L_TO_R'),
                this.makeSeatedSection('CAT_RIGHT', 'Khán Đài Phải', t2, 840, 420, 290, 250, 18, 0, 5, 6, 'R-', 'L_TO_R')
            ];
        } else {
            this.customConfig.sections = [
                { code: 'STAGE', name: 'MÀN HÌNH LED / BỤC DIỄN GIẢ', sectionType: 'STAGE', shapeType: 'RECT', posX: 320, posY: 50, width: 560, height: 70, rotation: 0, curveAngle: 0, fillColor: '#334155', seats: [] },
                this.makeSeatedSection('HALL_A', 'Hội trường Chính', t1, 240, 170, 720, 420, 0, 0, 6, 12, '', 'L_TO_R')
            ];
        }
        this.selectedSectionIdx = this.customConfig.sections.length > 1 ? 1 : 0;
        this.selectedSeatKeys.clear();
    }

    makeSeatedSection(code, name, tierCode, x, y, w, h, rot, curve, rows, cols, prefix, numberingRule) {
        const sec = {
            code, name, sectionType: 'SEATED', shapeType: 'RECT',
            ticketTypeCode: tierCode, posX: x, posY: y, width: w, height: h,
            rotation: rot, curveAngle: curve, rowCount: rows, colCount: cols,
            rowGap: 36, seatGap: 34, rowPrefix: prefix, numberingRule: numberingRule || 'L_TO_R',
            seats: []
        };
        this.regenerateSectionSeats(sec);
        return sec;
    }

    regenerateSectionSeats(sec) {
        const rows = Math.max(1, parseInt(sec.rowCount, 10) || 4);
        const cols = Math.max(1, parseInt(sec.colCount, 10) || 8);
        const rGap = Number(sec.rowGap || 36);
        const sGap = Number(sec.seatGap || 34);
        const cx = sec.posX + sec.width / 2;
        const cy = sec.posY + sec.height / 2;
        const rad = (Number(sec.rotation || 0) * Math.PI) / 180;
        const curve = Number(sec.curveAngle || 0);
        const prefix = (sec.rowPrefix || '').trim();
        const seats = [];

        for (let r = 1; r <= rows; r++) {
            const rowLbl = prefix + this.rowIdxToLabel(r);
            for (let c = 1; c <= cols; c++) {
                let num = c;
                if (sec.numberingRule === 'R_TO_L') num = cols - c + 1;
                else if (sec.numberingRule === 'ODD_EVEN') {
                    const mid = Math.ceil(cols / 2);
                    num = c <= mid ? (mid - c) * 2 + 1 : (c - mid) * 2;
                }
                const lx = (c - (cols + 1) / 2) * sGap;
                let ly = (r - (rows + 1) / 2) * rGap;
                if (Math.abs(curve) > 0.5 && cols > 1) {
                    const norm = ((c - 1) / (cols - 1)) * 2 - 1;
                    ly -= (1 - norm * norm) * (curve * 0.45);
                }
                const wx = Math.round((cx + lx * Math.cos(rad) - ly * Math.sin(rad)) * 10) / 10;
                const wy = Math.round((cy + lx * Math.sin(rad) + ly * Math.cos(rad)) * 10) / 10;
                seats.push({
                    seatCode: `${sec.code}-${rowLbl}${num}`,
                    rowLabel: rowLbl,
                    seatLabel: String(num),
                    seatRow: r,
                    seatCol: c,
                    posX: wx,
                    posY: wy,
                    radius: 13,
                    angle: sec.rotation || 0,
                    ticketTypeCode: sec.ticketTypeCode,
                    status: 'AVAILABLE'
                });
            }
        }
        sec.seats = seats;
    }

    rowIdxToLabel(r) {
        let s = '';
        let n = r;
        while (n > 0) {
            n--;
            s = String.fromCharCode(65 + (n % 26)) + s;
            n = Math.floor(n / 26);
        }
        return s || 'A';
    }

    openStudio() {
        const overlay = document.getElementById('qlsk-seatmap-studio-overlay');
        overlay.classList.add('open');
        if (this.customConfig.sections.length === 0) {
            this.applyTemplate('THEATER');
        }
        this.bindStudioEvents();
        this.refreshPaintDropdown();
        this.renderInspector();
        this.resizeCanvas();
        this.drawStudio();
    }

    closeStudio(saveChanges) {
        const overlay = document.getElementById('qlsk-seatmap-studio-overlay');
        overlay.classList.remove('open');
        if (saveChanges) {
            this.recalculateTierQuotasFromCustom();
            this.renderMount();
        }
    }

    recalculateTierQuotasFromCustom() {
        const counts = new Map();
        for (const sec of this.customConfig.sections) {
            if (sec.sectionType === 'STANDING') {
                counts.set(sec.ticketTypeCode, (counts.get(sec.ticketTypeCode) || 0) + Number(sec.capacity || 0));
            } else if (sec.sectionType === 'SEATED') {
                for (const s of (sec.seats || [])) {
                    if (s.status !== 'BLOCKED') {
                        const tc = s.ticketTypeCode || sec.ticketTypeCode;
                        counts.set(tc, (counts.get(tc) || 0) + 1);
                    }
                }
            }
        }
        this.ticketTypes.forEach(t => {
            if (counts.has(t.code)) t.quota = counts.get(t.code);
        });
    }

    bindStudioEvents() {
        if (this._studioBound) return;
        this._studioBound = true;

        const overlay = document.getElementById('qlsk-seatmap-studio-overlay');
        const canvas = document.getElementById('studio-canvas');

        overlay.querySelectorAll('[data-tool]').forEach(btn => {
            btn.addEventListener('click', () => {
                this.activeTool = btn.dataset.tool;
                overlay.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('active', b === btn));
                document.getElementById('studio-paint-card').style.display = this.activeTool === 'PAINT_TIER' || this.selectedSeatKeys.size > 0 ? 'block' : 'none';
            });
        });
        overlay.querySelector('[data-tool="SELECT"]')?.classList.add('active');

        document.getElementById('studio-cancel-btn').onclick = () => this.closeStudio(false);
        document.getElementById('studio-save-btn').onclick = () => this.closeStudio(true);
        document.getElementById('tpl-theater').onclick = () => { this.applyTemplate('THEATER'); this.renderInspector(); this.drawStudio(); };
        document.getElementById('tpl-concert').onclick = () => { this.applyTemplate('CONCERT'); this.renderInspector(); this.drawStudio(); };
        document.getElementById('tpl-workshop').onclick = () => { this.applyTemplate('WORKSHOP'); this.renderInspector(); this.drawStudio(); };

        document.getElementById('add-sec-stage').onclick = () => {
            this.customConfig.sections.push({
                code: 'STAGE_' + (this.customConfig.sections.length + 1),
                name: 'Sân khấu mới', sectionType: 'STAGE', shapeType: 'RECT',
                posX: 380, posY: 60, width: 420, height: 80, rotation: 0, curveAngle: 0, fillColor: '#334155', seats: []
            });
            this.selectedSectionIdx = this.customConfig.sections.length - 1;
            this.renderInspector();
            this.drawStudio();
        };
        document.getElementById('add-sec-seated').onclick = () => {
            const code = 'SEC_' + (this.customConfig.sections.length + 1);
            this.customConfig.sections.push(this.makeSeatedSection(
                code, 'Khu ghế mới ' + (this.customConfig.sections.length + 1),
                this.ticketTypes[0]?.code || 'TIER_1', 350, 260, 360, 200, 0, 0, 4, 8, '', 'L_TO_R'
            ));
            this.selectedSectionIdx = this.customConfig.sections.length - 1;
            this.renderInspector();
            this.drawStudio();
        };
        document.getElementById('add-sec-standing').onclick = () => {
            this.customConfig.sections.push({
                code: 'GA_' + (this.customConfig.sections.length + 1),
                name: 'Khu đứng GA ' + (this.customConfig.sections.length + 1),
                sectionType: 'STANDING', shapeType: 'RECT',
                ticketTypeCode: this.ticketTypes[0]?.code || 'TIER_1',
                posX: 400, posY: 260, width: 260, height: 150, rotation: 0, curveAngle: 0, capacity: 50, seats: []
            });
            this.selectedSectionIdx = this.customConfig.sections.length - 1;
            this.renderInspector();
            this.drawStudio();
        };

        document.getElementById('studio-svg-import').onchange = (e) => this.importSvgFile(e.target.files[0]);

        document.getElementById('studio-apply-selected-tier').onclick = () => {
            const tierCode = document.getElementById('studio-paint-tier-select').value;
            this.paintTierCode = tierCode;
            for (const key of this.selectedSeatKeys) {
                const [si, seatIdx] = key.split(':').map(Number);
                const s = this.customConfig.sections[si]?.seats?.[seatIdx];
                if (s) s.ticketTypeCode = tierCode;
            }
            this.drawStudio();
        };

        window.addEventListener('resize', () => {
            if (overlay.classList.contains('open')) { this.resizeCanvas(); this.drawStudio(); }
        });

        canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const rect = canvas.getBoundingClientRect();
            const mx = e.clientX - rect.left;
            const my = e.clientY - rect.top;
            const factor = e.deltaY < 0 ? 1.12 : 0.89;
            const nk = Math.max(0.25, Math.min(3.5, this.cam.k * factor));
            this.cam.x = mx - (mx - this.cam.x) * (nk / this.cam.k);
            this.cam.y = my - (my - this.cam.y) * (nk / this.cam.k);
            this.cam.k = nk;
            this.drawStudio();
        }, { passive: false });

        canvas.addEventListener('mousedown', (e) => this.onCanvasMouseDown(e));
        window.addEventListener('mousemove', (e) => this.onCanvasMouseMove(e));
        window.addEventListener('mouseup', (e) => this.onCanvasMouseUp(e));
    }

    refreshPaintDropdown() {
        const sel = document.getElementById('studio-paint-tier-select');
        if (!sel) return;
        sel.innerHTML = this.ticketTypes.map(t => `<option value="${t.code}">${t.name} (${Number(t.price || 0).toLocaleString('vi-VN')}đ)</option>`).join('');
        this.paintTierCode = sel.value;
    }

    importSvgFile(file) {
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const doc = new DOMParser().parseFromString(reader.result, 'image/svg+xml');
                const shapes = doc.querySelectorAll('rect, path, polygon');
                let added = 0;
                shapes.forEach((node, i) => {
                    if (added >= 24) return;
                    const id = node.getAttribute('id') || `SVG_${i + 1}`;
                    const x = parseFloat(node.getAttribute('x')) || 120 + (added % 4) * 220;
                    const y = parseFloat(node.getAttribute('y')) || 120 + Math.floor(added / 4) * 160;
                    const w = parseFloat(node.getAttribute('width')) || 180;
                    const h = parseFloat(node.getAttribute('height')) || 110;
                    const d = node.getAttribute('d') || '';
                    const isStage = id.toLowerCase().includes('stage') || id.toLowerCase().includes('san');
                    this.customConfig.sections.push({
                        code: id.slice(0, 20),
                        name: id,
                        sectionType: isStage ? 'STAGE' : 'STANDING',
                        shapeType: d ? 'POLYGON' : 'RECT',
                        ticketTypeCode: isStage ? null : (this.ticketTypes[0]?.code || 'TIER_1'),
                        posX: x, posY: y, width: w, height: h, rotation: 0, curveAngle: 0,
                        svgPath: d, fillColor: node.getAttribute('fill') || '#3b82f6', capacity: isStage ? 0 : 40, seats: []
                    });
                    added++;
                });
                this.renderInspector();
                this.drawStudio();
            } catch (err) {
                alert('Không thể phân tích file SVG: ' + err.message);
            }
        };
        reader.readAsText(file);
    }

    screenToWorld(clientX, clientY) {
        const canvas = document.getElementById('studio-canvas');
        const rect = canvas.getBoundingClientRect();
        const sx = clientX - rect.left;
        const sy = clientY - rect.top;
        return {
            x: (sx - this.cam.x) / this.cam.k,
            y: (sy - this.cam.y) / this.cam.k,
            sx, sy
        };
    }

    hitTestSeat(wx, wy) {
        for (let si = this.customConfig.sections.length - 1; si >= 0; si--) {
            const sec = this.customConfig.sections[si];
            if (sec.sectionType !== 'SEATED') continue;
            const seats = sec.seats || [];
            for (let j = seats.length - 1; j >= 0; j--) {
                const s = seats[j];
                const dx = wx - s.posX;
                const dy = wy - s.posY;
                const r = (s.radius || 13) + 3;
                if (dx * dx + dy * dy <= r * r) return { si, j, s };
            }
        }
        return null;
    }

    hitTestSection(wx, wy) {
        for (let i = this.customConfig.sections.length - 1; i >= 0; i--) {
            const sec = this.customConfig.sections[i];
            if (sec.svgPath && /^[Mm]/.test(sec.svgPath.trim())) {
                const canvas = document.getElementById('studio-canvas');
                const ctx = canvas ? canvas.getContext('2d') : null;
                if (ctx && ctx.isPointInPath(new Path2D(sec.svgPath), wx, wy)) return i;
            }
            const cx = sec.posX + sec.width / 2;
            const cy = sec.posY + sec.height / 2;
            const rad = -((Number(sec.rotation || 0) * Math.PI) / 180);
            const dx = wx - cx;
            const dy = wy - cy;
            const lx = dx * Math.cos(rad) - dy * Math.sin(rad) + cx;
            const ly = dx * Math.sin(rad) + dy * Math.cos(rad) + cy;
            if (lx >= sec.posX && lx <= sec.posX + sec.width && ly >= sec.posY && ly <= sec.posY + sec.height) {
                return i;
            }
        }
        return -1;
    }

    onCanvasMouseDown(e) {
        const pt = this.screenToWorld(e.clientX, e.clientY);
        if (e.button === 1 || e.shiftKey) {
            this.dragState = { type: 'PAN', startX: e.clientX, startY: e.clientY, camX: this.cam.x, camY: this.cam.y };
            return;
        }

        const seatHit = this.hitTestSeat(pt.x, pt.y);
        if (this.activeTool === 'BLOCK' && seatHit) {
            seatHit.s.status = seatHit.s.status === 'BLOCKED' ? 'AVAILABLE' : 'BLOCKED';
            this.drawStudio();
            return;
        }
        if (this.activeTool === 'DELETE_SEAT' && seatHit) {
            this.customConfig.sections[seatHit.si].seats.splice(seatHit.j, 1);
            this.drawStudio();
            return;
        }
        if (this.activeTool === 'PAINT_TIER' && seatHit) {
            seatHit.s.ticketTypeCode = document.getElementById('studio-paint-tier-select')?.value || this.paintTierCode;
            this.drawStudio();
            return;
        }
        if (this.activeTool === 'MARQUEE') {
            this.dragState = { type: 'MARQUEE', x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y };
            return;
        }

        if (seatHit && e.altKey) {
            this.dragState = { type: 'MOVE_SEAT', si: seatHit.si, j: seatHit.j, startX: pt.x, startY: pt.y, origX: seatHit.s.posX, origY: seatHit.s.posY };
            return;
        }

        const secIdx = this.hitTestSection(pt.x, pt.y);
        this.selectedSectionIdx = secIdx;
        this.renderInspector();
        if (secIdx >= 0) {
            const sec = this.customConfig.sections[secIdx];
            this.dragState = {
                type: 'MOVE_SECTION', idx: secIdx, startX: pt.x, startY: pt.y,
                origX: sec.posX, origY: sec.posY,
                origSeats: (sec.seats || []).map(s => ({ posX: s.posX, posY: s.posY }))
            };
        } else {
            this.dragState = { type: 'PAN', startX: e.clientX, startY: e.clientY, camX: this.cam.x, camY: this.cam.y };
        }
        this.drawStudio();
    }

    onCanvasMouseMove(e) {
        if (!this.dragState) return;
        if (this.dragState.type === 'PAN') {
            this.cam.x = this.dragState.camX + (e.clientX - this.dragState.startX);
            this.cam.y = this.dragState.camY + (e.clientY - this.dragState.startY);
            this.drawStudio();
            return;
        }
        const pt = this.screenToWorld(e.clientX, e.clientY);
        if (this.dragState.type === 'MOVE_SECTION') {
            const dx = Math.round((pt.x - this.dragState.startX) / 5) * 5;
            const dy = Math.round((pt.y - this.dragState.startY) / 5) * 5;
            const sec = this.customConfig.sections[this.dragState.idx];
            sec.posX = this.dragState.origX + dx;
            sec.posY = this.dragState.origY + dy;
            (sec.seats || []).forEach((s, idx) => {
                s.posX = this.dragState.origSeats[idx].posX + dx;
                s.posY = this.dragState.origSeats[idx].posY + dy;
            });
            this.drawStudio();
        } else if (this.dragState.type === 'MOVE_SEAT') {
            const s = this.customConfig.sections[this.dragState.si]?.seats?.[this.dragState.j];
            if (s) {
                s.posX = Math.round(this.dragState.origX + (pt.x - this.dragState.startX));
                s.posY = Math.round(this.dragState.origY + (pt.y - this.dragState.startY));
                this.drawStudio();
            }
        } else if (this.dragState.type === 'MARQUEE') {
            this.dragState.x1 = pt.x;
            this.dragState.y1 = pt.y;
            this.drawStudio();
        }
    }

    onCanvasMouseUp() {
        if (!this.dragState) return;
        if (this.dragState.type === 'MARQUEE') {
            const minX = Math.min(this.dragState.x0, this.dragState.x1);
            const maxX = Math.max(this.dragState.x0, this.dragState.x1);
            const minY = Math.min(this.dragState.y0, this.dragState.y1);
            const maxY = Math.max(this.dragState.y0, this.dragState.y1);
            this.selectedSeatKeys.clear();
            this.customConfig.sections.forEach((sec, si) => {
                (sec.seats || []).forEach((s, j) => {
                    if (s.posX >= minX && s.posX <= maxX && s.posY >= minY && s.posY <= maxY) {
                        this.selectedSeatKeys.add(`${si}:${j}`);
                    }
                });
            });
            document.getElementById('studio-paint-card').style.display = this.selectedSeatKeys.size > 0 ? 'block' : 'none';
            this.drawStudio();
        } else if (this.dragState.type === 'MOVE_SECTION') {
            this.renderInspector();
        }
        this.dragState = null;
    }

    renderInspector() {
        const body = document.getElementById('studio-inspector-body');
        if (!body) return;
        const sec = this.customConfig.sections[this.selectedSectionIdx];
        if (!sec) {
            body.innerHTML = '<div style="color:#94a3b8;">Chưa chọn phân khu. Nhấp vào một khối trên bản đồ để chỉnh sửa.</div>';
            return;
        }
        const tierOpts = this.ticketTypes.map(t => `<option value="${t.code}" ${sec.ticketTypeCode === t.code ? 'selected' : ''}>${t.name}</option>`).join('');

        body.innerHTML = `
            <div class="studio-field"><label>Tên phân khu</label><input type="text" id="ins-name" value="${this.escapeAttr(sec.name)}"></div>
            ${sec.sectionType !== 'STAGE' ? `<div class="studio-field"><label>Hạng mục vé áp dụng</label><select id="ins-tier">${tierOpts}</select></div>` : ''}
            <div class="studio-grid-2">
                <div class="studio-field"><label>X</label><input type="number" id="ins-x" value="${Math.round(sec.posX)}"></div>
                <div class="studio-field"><label>Y</label><input type="number" id="ins-y" value="${Math.round(sec.posY)}"></div>
                <div class="studio-field"><label>Rộng</label><input type="number" id="ins-w" value="${Math.round(sec.width)}"></div>
                <div class="studio-field"><label>Cao</label><input type="number" id="ins-h" value="${Math.round(sec.height)}"></div>
            </div>
            <div class="studio-grid-2">
                <div class="studio-field"><label>Xoay (°)</label><input type="number" id="ins-rot" min="-180" max="180" value="${sec.rotation || 0}"></div>
                <div class="studio-field"><label>Độ cong (°)</label><input type="number" id="ins-curve" min="-120" max="120" value="${sec.curveAngle || 0}"></div>
            </div>
            ${sec.sectionType === 'STANDING' ? `
                <div class="studio-field"><label>Sức chứa khu đứng</label><input type="number" id="ins-cap" min="1" value="${sec.capacity || 50}"></div>
            ` : ''}
            ${sec.sectionType === 'SEATED' ? `
                <div class="studio-grid-2">
                    <div class="studio-field"><label>Số hàng</label><input type="number" id="ins-rows" min="1" max="26" value="${sec.rowCount || 4}"></div>
                    <div class="studio-field"><label>Ghế / hàng</label><input type="number" id="ins-cols" min="1" max="30" value="${sec.colCount || 8}"></div>
                    <div class="studio-field"><label>Tiền tố hàng</label><input type="text" id="ins-prefix" value="${this.escapeAttr(sec.rowPrefix || '')}"></div>
                    <div class="studio-field"><label>Đánh số ghế</label>
                        <select id="ins-rule">
                            <option value="L_TO_R" ${sec.numberingRule === 'L_TO_R' ? 'selected' : ''}>1, 2, 3 (Trái-Phải)</option>
                            <option value="R_TO_L" ${sec.numberingRule === 'R_TO_L' ? 'selected' : ''}>Phải-Trái</option>
                            <option value="ODD_EVEN" ${sec.numberingRule === 'ODD_EVEN' ? 'selected' : ''}>Nhà hát Lẻ-Chẵn</option>
                        </select>
                    </div>
                </div>
                <button type="button" class="studio-btn primary" id="ins-regen-btn" style="width:100%; justify-content:center; margin-top:0.35rem;">
                    <i class="fa-solid fa-rotate"></i> Cập nhật & Sinh lại ghế khu này
                </button>
            ` : ''}
            <button type="button" class="studio-btn" id="ins-delete-sec" style="width:100%; justify-content:center; margin-top:0.5rem; color:#fca5a5; border-color:#7f1d1d;">
                <i class="fa-solid fa-trash"></i> Xóa phân khu này
            </button>
        `;

        const bindVal = (id, fn) => {
            const el = document.getElementById(id);
            if (el) el.onchange = () => { fn(el.value); this.drawStudio(); };
        };
        bindVal('ins-name', v => sec.name = v);
        bindVal('ins-tier', v => {
            sec.ticketTypeCode = v;
            (sec.seats || []).forEach(s => s.ticketTypeCode = v);
        });
        bindVal('ins-x', v => sec.posX = Number(v));
        bindVal('ins-y', v => sec.posY = Number(v));
        bindVal('ins-w', v => sec.width = Math.max(60, Number(v)));
        bindVal('ins-h', v => sec.height = Math.max(40, Number(v)));
        bindVal('ins-rot', v => sec.rotation = Number(v));
        bindVal('ins-curve', v => sec.curveAngle = Number(v));
        bindVal('ins-cap', v => sec.capacity = Math.max(1, parseInt(v, 10) || 1));
        bindVal('ins-rows', v => sec.rowCount = Math.max(1, parseInt(v, 10) || 1));
        bindVal('ins-cols', v => sec.colCount = Math.max(1, parseInt(v, 10) || 1));
        bindVal('ins-prefix', v => sec.rowPrefix = v);
        bindVal('ins-rule', v => sec.numberingRule = v);

        const regenBtn = document.getElementById('ins-regen-btn');
        if (regenBtn) regenBtn.onclick = () => { this.regenerateSectionSeats(sec); this.drawStudio(); };

        document.getElementById('ins-delete-sec').onclick = () => {
            this.customConfig.sections.splice(this.selectedSectionIdx, 1);
            this.selectedSectionIdx = -1;
            this.renderInspector();
            this.drawStudio();
        };
    }

    resizeCanvas() {
        const canvas = document.getElementById('studio-canvas');
        if (!canvas || !canvas.parentElement) return;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = canvas.parentElement.clientWidth * dpr;
        canvas.height = canvas.parentElement.clientHeight * dpr;
    }

    drawStudio() {
        const canvas = document.getElementById('studio-canvas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.translate(this.cam.x, this.cam.y);
        ctx.scale(this.cam.k, this.cam.k);

        // Viewport background & grid
        const vw = this.customConfig.viewportWidth;
        const vh = this.customConfig.viewportHeight;
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 2;
        ctx.fillRect(0, 0, vw, vh);
        ctx.strokeRect(0, 0, vw, vh);

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.lineWidth = 1;
        for (let x = 40; x < vw; x += 40) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, vh); ctx.stroke(); }
        for (let y = 40; y < vh; y += 40) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(vw, y); ctx.stroke(); }

        const tierColorMap = new Map(this.ticketTypes.map(t => [t.code, t.color || '#3b82f6']));

        this.customConfig.sections.forEach((sec, idx) => {
            const isSel = idx === this.selectedSectionIdx;
            const tColor = tierColorMap.get(sec.ticketTypeCode) || sec.fillColor || '#3b82f6';
            const cx = sec.posX + sec.width / 2;
            const cy = sec.posY + sec.height / 2;
            const rotRad = (Number(sec.rotation || 0) * Math.PI) / 180;

            ctx.save();
            ctx.fillStyle = sec.sectionType === 'STAGE' ? '#334155' : (sec.sectionType === 'STANDING' ? tColor + '33' : 'rgba(30,41,59,0.75)');
            ctx.strokeStyle = isSel ? '#2dc275' : (sec.sectionType === 'STAGE' ? '#64748b' : tColor);
            ctx.lineWidth = isSel ? 3 : 1.5;

            if (sec.svgPath && /^[Mm]/.test(sec.svgPath.trim())) {
                const p = new Path2D(sec.svgPath);
                ctx.fill(p);
                ctx.stroke(p);
            } else {
                if (Math.abs(rotRad) > 0.001) {
                    ctx.translate(cx, cy);
                    ctx.rotate(rotRad);
                    ctx.translate(-cx, -cy);
                }
                if (sec.shapeType === 'STAGE_T' && sec.sectionType === 'STAGE') {
                    const w = sec.width, h = sec.height, x = sec.posX, y = sec.posY;
                    ctx.beginPath();
                    ctx.moveTo(x, y); ctx.lineTo(x + w, y);
                    ctx.lineTo(x + w, y + h * 0.52);
                    ctx.lineTo(x + w * 0.62, y + h * 0.52);
                    ctx.lineTo(x + w * 0.62, y + h);
                    ctx.lineTo(x + w * 0.38, y + h);
                    ctx.lineTo(x + w * 0.38, y + h * 0.52);
                    ctx.lineTo(x, y + h * 0.52);
                    ctx.closePath();
                    ctx.fill(); ctx.stroke();
                } else if (sec.shapeType === 'ARC' && sec.sectionType === 'STAGE') {
                    const w = sec.width, h = sec.height, x = sec.posX, y = sec.posY;
                    ctx.beginPath();
                    ctx.moveTo(x, y);
                    ctx.lineTo(x + w, y);
                    ctx.lineTo(x + w, y + h * 0.72);
                    ctx.quadraticCurveTo(x + w / 2, y + h * 1.18, x, y + h * 0.72);
                    ctx.closePath();
                    ctx.fill(); ctx.stroke();
                } else {
                    ctx.beginPath();
                    ctx.roundRect(sec.posX, sec.posY, sec.width, sec.height, 10);
                    ctx.fill(); ctx.stroke();
                }
            }

            ctx.fillStyle = '#e2e8f0';
            ctx.font = 'bold 13px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(sec.name, cx, sec.posY + (sec.sectionType === 'SEATED' ? 18 : sec.height / 2));
            if (sec.sectionType === 'STANDING') {
                ctx.fillStyle = '#cbd5e1';
                ctx.font = '12px sans-serif';
                ctx.fillText(`Khu đứng • ${sec.capacity} chỗ`, cx, cy + 20);
            }
            ctx.restore();

            (sec.seats || []).forEach((s, j) => {
                const seatColor = s.status === 'BLOCKED' ? '#475569' : (tierColorMap.get(s.ticketTypeCode) || tColor);
                const isBoxSel = this.selectedSeatKeys.has(`${idx}:${j}`);
                ctx.beginPath();
                ctx.arc(s.posX, s.posY, s.radius || 13, 0, Math.PI * 2);
                ctx.fillStyle = seatColor;
                ctx.fill();
                ctx.lineWidth = isBoxSel ? 3 : 1.2;
                ctx.strokeStyle = isBoxSel ? '#ffffff' : '#0f172a';
                ctx.stroke();

                ctx.fillStyle = '#ffffff';
                ctx.font = 'bold 9px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(`${s.rowLabel}${s.seatLabel}`, s.posX, s.posY);
            });
        });

        if (this.dragState && this.dragState.type === 'MARQUEE') {
            ctx.fillStyle = 'rgba(45, 194, 117, 0.15)';
            ctx.strokeStyle = '#2dc275';
            ctx.lineWidth = 1.5;
            const x = Math.min(this.dragState.x0, this.dragState.x1);
            const y = Math.min(this.dragState.y0, this.dragState.y1);
            const w = Math.abs(this.dragState.x1 - this.dragState.x0);
            const h = Math.abs(this.dragState.y1 - this.dragState.y0);
            ctx.fillRect(x, y, w, h);
            ctx.strokeRect(x, y, w, h);
        }

        ctx.restore();
        const badge = document.getElementById('studio-capacity-badge');
        if (badge) badge.textContent = `${this.computeCustomCapacity()} chỗ khả dụng`;
    }

    escapeAttr(s) {
        return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    }
}
