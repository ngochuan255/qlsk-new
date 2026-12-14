// ====================================================================
// TICKETBOX-GRADE CANVAS 2D SEAT MAP VIEWER + SPATIAL HASH GRID
// ====================================================================

class TicketboxSeatMapViewer {
    constructor(containerId, options = {}) {
        this.container = document.getElementById(containerId);
        this.onSelectionChange = options.onSelectionChange || (() => {});
        this.seatMap = null;
        this.selectedSeats = new Map();     // seatId -> seatDto
        this.standingCounts = new Map();    // sectionId -> { section, quantity }
        this.activeTierFilter = null;
        this.hoveredSeat = null;
        this.hoveredSection = null;
        this.cam = { x: 0, y: 0, k: 1 };
        this.spatialGrid = new Map();
        this.cellSize = 96;
        this.drag = null;
        this.didMove = false;
    }

    render(seatMapDto) {
        this.seatMap = seatMapDto;
        if (!this.container) return;

        const seats = seatMapDto?.seats || [];
        const sections = seatMapDto?.sections || [];
        if (seats.length === 0 && sections.length === 0) {
            this.container.innerHTML = '<p style="color:#94a3b8; padding:1rem;">Sự kiện này không áp dụng sơ đồ chỗ ngồi cố định.</p>';
            return;
        }

        const tiers = seatMapDto.ticketTypes || [];
        const filterChips = tiers.map(t => `
            <button type="button" class="tb-tier-chip" data-tier-id="${t.id}" data-tier-name="${t.name}">
                <span class="tb-tier-dot" style="background:${t.color || '#3b82f6'};"></span>
                <span>${t.name}</span>
                <span style="color:#2dc275;">${Number(t.price || 0) > 0 ? Number(t.price).toLocaleString('vi-VN') + 'đ' : 'Miễn phí'}</span>
            </button>
        `).join('');

        this.container.innerHTML = `
            <div class="seat-map-wrapper">
                <div class="tb-tier-filter-bar">
                    <button type="button" class="tb-tier-chip active" data-tier-id="ALL">Tất cả hạng vé</button>
                    ${filterChips}
                </div>
                <div class="tb-canvas-shell" id="tb-canvas-shell">
                    <canvas class="tb-main-canvas" id="tb-main-canvas"></canvas>
                    <div class="tb-zoom-controls">
                        <button type="button" class="tb-zoom-btn" id="tb-zoom-in" title="Phóng to">+</button>
                        <button type="button" class="tb-zoom-btn" id="tb-zoom-out" title="Thu nhỏ">-</button>
                        <button type="button" class="tb-zoom-btn" id="tb-zoom-fit" title="Vừa khung"><i class="fa-solid fa-expand"></i></button>
                    </div>
                    <canvas class="tb-minimap" id="tb-minimap" width="168" height="112"></canvas>
                    <div class="tb-tooltip" id="tb-tooltip"></div>
                    <div class="tb-ga-modal" id="tb-ga-modal">
                        <div class="tb-ga-card" id="tb-ga-card"></div>
                    </div>
                </div>
                <div class="seat-legend">
                    <div class="legend-item"><div class="legend-box" style="background:#f8fafc; border:2px solid #94a3b8;"></div> Đang trống</div>
                    <div class="legend-item"><div class="legend-box" style="background:#2dc275;"></div> Đang chọn</div>
                    <div class="legend-item"><div class="legend-box" style="background:#f97316;"></div> Đang giữ chỗ</div>
                    <div class="legend-item"><div class="legend-box" style="background:#ef4444;"></div> Đã bán / Đã đặt</div>
                    <div class="legend-item"><div class="legend-box" style="background:#475569;"></div> Khóa kỹ thuật</div>
                </div>
            </div>
        `;

        this.buildSpatialIndex();
        this.bindEvents();
        this.resizeAndFit();
        this.draw();
    }

    buildSpatialIndex() {
        this.spatialGrid.clear();
        const seats = this.seatMap?.seats || [];
        for (const s of seats) {
            const gx = Math.floor((s.posX || 0) / this.cellSize);
            const gy = Math.floor((s.posY || 0) / this.cellSize);
            const key = `${gx},${gy}`;
            if (!this.spatialGrid.has(key)) this.spatialGrid.set(key, []);
            this.spatialGrid.get(key).push(s);
        }
    }

    resizeAndFit() {
        const shell = document.getElementById('tb-canvas-shell');
        const canvas = document.getElementById('tb-main-canvas');
        if (!shell || !canvas) return;
        const dpr = window.devicePixelRatio || 1;
        const w = shell.clientWidth || 800;
        const h = shell.clientHeight || 520;
        canvas.width = w * dpr;
        canvas.height = h * dpr;

        const vw = this.seatMap.viewportWidth || 1200;
        const vh = this.seatMap.viewportHeight || 800;
        const k = Math.min(w / vw, h / vh) * 0.92;
        this.cam = {
            k,
            x: (w - vw * k) / 2,
            y: (h - vh * k) / 2
        };
    }

    bindEvents() {
        const canvas = document.getElementById('tb-main-canvas');
        const shell = document.getElementById('tb-canvas-shell');

        this.container.querySelectorAll('.tb-tier-chip').forEach(chip => {
            chip.addEventListener('click', () => {
                this.container.querySelectorAll('.tb-tier-chip').forEach(c => c.classList.remove('active'));
                chip.classList.add('active');
                this.activeTierFilter = chip.dataset.tierId === 'ALL' ? null : chip.dataset.tierName;
                this.draw();
            });
        });

        document.getElementById('tb-zoom-in').onclick = () => this.zoomAt(shell.clientWidth / 2, shell.clientHeight / 2, 1.22);
        document.getElementById('tb-zoom-out').onclick = () => this.zoomAt(shell.clientWidth / 2, shell.clientHeight / 2, 0.82);
        document.getElementById('tb-zoom-fit').onclick = () => { this.resizeAndFit(); this.draw(); };

        canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const rect = canvas.getBoundingClientRect();
            this.zoomAt(e.clientX - rect.left, e.clientY - rect.top, e.deltaY < 0 ? 1.14 : 0.88);
        }, { passive: false });

        canvas.addEventListener('pointerdown', (e) => {
            this.didMove = false;
            this.drag = { sx: e.clientX, sy: e.clientY, cx: this.cam.x, cy: this.cam.y };
            canvas.setPointerCapture(e.pointerId);
        });

        canvas.addEventListener('pointermove', (e) => {
            const rect = canvas.getBoundingClientRect();
            const sx = e.clientX - rect.left;
            const sy = e.clientY - rect.top;

            if (this.drag) {
                const dx = e.clientX - this.drag.sx;
                const dy = e.clientY - this.drag.sy;
                if (Math.hypot(dx, dy) > 4) this.didMove = true;
                this.cam.x = this.drag.cx + dx;
                this.cam.y = this.drag.cy + dy;
                this.draw();
                return;
            }

            const wx = (sx - this.cam.x) / this.cam.k;
            const wy = (sy - this.cam.y) / this.cam.k;
            this.updateHover(wx, wy, sx, sy);
        });

        canvas.addEventListener('pointerup', (e) => {
            const moved = this.didMove;
            this.drag = null;
            if (!moved) {
                const rect = canvas.getBoundingClientRect();
                const sx = e.clientX - rect.left;
                const sy = e.clientY - rect.top;
                const wx = (sx - this.cam.x) / this.cam.k;
                const wy = (sy - this.cam.y) / this.cam.k;
                this.handleCanvasClick(wx, wy);
            }
        });

        window.addEventListener('resize', () => {
            if (document.getElementById('tb-main-canvas')) {
                this.resizeAndFit();
                this.draw();
            }
        });
    }

    zoomAt(sx, sy, factor) {
        const nk = Math.max(0.3, Math.min(4.0, this.cam.k * factor));
        this.cam.x = sx - (sx - this.cam.x) * (nk / this.cam.k);
        this.cam.y = sy - (sy - this.cam.y) * (nk / this.cam.k);
        this.cam.k = nk;
        this.draw();
    }

    hitTestSeat(wx, wy) {
        const gx = Math.floor(wx / this.cellSize);
        const gy = Math.floor(wy / this.cellSize);
        let best = null;
        let bestDist = Infinity;
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                const bucket = this.spatialGrid.get(`${gx + dx},${gy + dy}`);
                if (!bucket) continue;
                for (const s of bucket) {
                    const r = (s.radius || 14) + 3;
                    const dist2 = (wx - s.posX) ** 2 + (wy - s.posY) ** 2;
                    if (dist2 <= r * r && dist2 < bestDist) {
                        best = s;
                        bestDist = dist2;
                    }
                }
            }
        }
        return best;
    }

    hitTestStandingSection(wx, wy) {
        const sections = this.seatMap?.sections || [];
        const canvas = document.getElementById('tb-main-canvas');
        const ctx = canvas ? canvas.getContext('2d') : null;
        for (let i = sections.length - 1; i >= 0; i--) {
            const sec = sections[i];
            if (sec.sectionType !== 'STANDING') continue;
            if (sec.svgPath && /^[Mm]/.test(sec.svgPath.trim()) && ctx) {
                if (ctx.isPointInPath(new Path2D(sec.svgPath), wx, wy)) return sec;
                continue;
            }
            const cx = sec.posX + sec.width / 2;
            const cy = sec.posY + sec.height / 2;
            const rad = -((Number(sec.rotation || 0) * Math.PI) / 180);
            const dx = wx - cx;
            const dy = wy - cy;
            const lx = dx * Math.cos(rad) - dy * Math.sin(rad) + cx;
            const ly = dx * Math.sin(rad) + dy * Math.cos(rad) + cy;
            if (lx >= sec.posX && lx <= sec.posX + sec.width && ly >= sec.posY && ly <= sec.posY + sec.height) {
                return sec;
            }
        }
        return null;
    }

    updateHover(wx, wy, sx, sy) {
        const seat = this.hitTestSeat(wx, wy);
        const sec = !seat ? this.hitTestStandingSection(wx, wy) : null;
        const tip = document.getElementById('tb-tooltip');
        const canvas = document.getElementById('tb-main-canvas');

        this.hoveredSeat = seat;
        this.hoveredSection = sec;

        if (!seat && !sec) {
            if (tip) tip.style.display = 'none';
            if (canvas) canvas.style.cursor = 'grab';
            return;
        }

        if (canvas) canvas.style.cursor = 'pointer';
        if (tip) {
            if (seat) {
                const stText = seat.status === 'BOOKED' ? 'Đã có người đặt'
                    : (seat.status === 'BLOCKED' ? 'Khóa kỹ thuật'
                    : (seat.status === 'HELD' && !seat.heldByCurrentUser ? 'Đang có người giữ'
                    : (this.selectedSeats.has(seat.id) ? 'Đang chọn' : 'Còn trống')));
                const priceText = Number(seat.price || 0) > 0 ? Number(seat.price).toLocaleString('vi-VN') + ' ₫' : 'Miễn phí';
                tip.innerHTML = `
                    <div style="font-weight:800; color:#2dc275; margin-bottom:2px;">Ghế ${seat.seatCode}</div>
                    <div>Khu: <strong>${seat.sectionName || 'Chính'}</strong> • Hàng ${seat.rowLabel || seat.seatRow}</div>
                    <div>Hạng vé: <span style="color:${seat.color || '#93c5fd'}; font-weight:700;">${seat.ticketTypeName || seat.seatType}</span></div>
                    <div>Giá: <strong>${priceText}</strong> • ${stText}</div>
                `;
            } else if (sec) {
                const priceText = Number(sec.price || 0) > 0 ? Number(sec.price).toLocaleString('vi-VN') + ' ₫' : 'Miễn phí';
                tip.innerHTML = `
                    <div style="font-weight:800; color:#2dc275; margin-bottom:2px;">${sec.name} (Khu đứng GA)</div>
                    <div>Hạng vé: <strong>${sec.ticketTypeName || 'GA'}</strong></div>
                    <div>Giá: <strong>${priceText}</strong> • Còn ${sec.remainingCapacity} / ${sec.capacity} chỗ</div>
                    <div style="color:#94a3b8; font-size:0.74rem;">Nhấp để chọn số lượng vé</div>
                `;
            }
            tip.style.left = Math.min(sx + 14, (this.container.clientWidth || 700) - 210) + 'px';
            tip.style.top = Math.max(10, sy - 10) + 'px';
            tip.style.display = 'block';
        }
    }

    handleCanvasClick(wx, wy) {
        const seat = this.hitTestSeat(wx, wy);
        if (seat) {
            const unavailable = seat.status === 'BOOKED' || seat.status === 'BLOCKED'
                || (seat.status === 'HELD' && !seat.heldByCurrentUser);
            if (unavailable) {
                if (typeof showToast === 'function') showToast(`Ghế ${seat.seatCode} hiện không khả dụng`, 'warning');
                return;
            }
            if (this.selectedSeats.has(seat.id)) {
                this.selectedSeats.delete(seat.id);
            } else {
                const maxTotal = this.seatMap.maxTicketsPerUser || 6;
                const currentTotal = this.getTotalSelectedCount();
                if (currentTotal >= maxTotal) {
                    if (typeof showToast === 'function') showToast(`Mỗi tài khoản chỉ được chọn tối đa ${maxTotal} vé`, 'warning');
                    return;
                }
                this.selectedSeats.set(seat.id, seat);
            }
            this.draw();
            this.emitSelection();
            return;
        }

        const sec = this.hitTestStandingSection(wx, wy);
        if (sec) {
            this.openStandingModal(sec);
        }
    }

    openStandingModal(sec) {
        const modal = document.getElementById('tb-ga-modal');
        const card = document.getElementById('tb-ga-card');
        if (!modal || !card) return;
        const current = this.standingCounts.get(sec.id)?.quantity || 0;
        const maxAvail = Math.min(sec.remainingCapacity || 0, this.seatMap.maxTicketsPerUser || 6);
        let qty = current;

        const renderCard = () => {
            const priceText = Number(sec.price || 0) > 0 ? Number(sec.price).toLocaleString('vi-VN') + ' ₫' : 'Miễn phí';
            card.innerHTML = `
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.75rem;">
                    <strong style="font-size:1.05rem;">${sec.name}</strong>
                    <button type="button" id="ga-close-btn" style="background:none; border:none; color:#94a3b8; font-size:1.3rem; cursor:pointer;">&times;</button>
                </div>
                <div style="font-size:0.85rem; color:#cbd5e1; margin-bottom:1rem;">
                    Hạng vé: <strong style="color:${sec.color || '#2dc275'};">${sec.ticketTypeName || 'Khu đứng'}</strong><br>
                    Đơn giá: <strong>${priceText}</strong> • Còn trống: <strong>${sec.remainingCapacity}</strong> chỗ
                </div>
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:1.25rem;">
                    <span>Số lượng vé:</span>
                    <div class="qty-stepper" style="color:#0f172a;">
                        <button type="button" id="ga-minus">-</button>
                        <span id="ga-qty-val">${qty}</span>
                        <button type="button" id="ga-plus">+</button>
                    </div>
                </div>
                <button type="button" id="ga-apply-btn" class="btn btn-primary" style="width:100%;">Xác nhận khu vực này</button>
            `;
            card.querySelector('#ga-close-btn').onclick = () => { modal.style.display = 'none'; };
            card.querySelector('#ga-minus').onclick = () => { qty = Math.max(0, qty - 1); card.querySelector('#ga-qty-val').textContent = qty; };
            card.querySelector('#ga-plus').onclick = () => {
                const otherTotal = this.getTotalSelectedCount() - current;
                const capLimit = Math.min(maxAvail, (this.seatMap.maxTicketsPerUser || 6) - otherTotal);
                if (qty < capLimit) {
                    qty++;
                    card.querySelector('#ga-qty-val').textContent = qty;
                } else if (typeof showToast === 'function') {
                    showToast(`Đã đạt giới hạn tối đa vé cho phép`, 'warning');
                }
            };
            card.querySelector('#ga-apply-btn').onclick = () => {
                if (qty <= 0) this.standingCounts.delete(sec.id);
                else this.standingCounts.set(sec.id, { section: sec, quantity: qty });
                modal.style.display = 'none';
                this.draw();
                this.emitSelection();
            };
        };
        renderCard();
        modal.style.display = 'flex';
    }

    getTotalSelectedCount() {
        let total = this.selectedSeats.size;
        for (const item of this.standingCounts.values()) total += item.quantity;
        return total;
    }

    removeSeat(seatId) {
        this.selectedSeats.delete(seatId);
        this.draw();
        this.emitSelection();
    }

    removeStanding(sectionId) {
        this.standingCounts.delete(sectionId);
        this.draw();
        this.emitSelection();
    }

    emitSelection() {
        this.onSelectionChange({
            seats: Array.from(this.selectedSeats.values()),
            standingItems: Array.from(this.standingCounts.values())
        });
    }

    draw() {
        const canvas = document.getElementById('tb-main-canvas');
        if (!canvas || !this.seatMap) return;
        const ctx = canvas.getContext('2d');
        const dpr = window.devicePixelRatio || 1;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        ctx.save();
        ctx.scale(dpr, dpr);
        ctx.translate(this.cam.x, this.cam.y);
        ctx.scale(this.cam.k, this.cam.k);

        this.renderScene(ctx, false);
        ctx.restore();
        this.drawMinimap();
    }

    renderScene(ctx, isMinimap) {
        const sections = this.seatMap.sections || [];
        const seats = this.seatMap.seats || [];

        for (const sec of sections) {
            const isStage = sec.sectionType === 'STAGE';
            const isStanding = sec.sectionType === 'STANDING';
            const standingQty = this.standingCounts.get(sec.id)?.quantity || 0;
            const dimmed = this.activeTierFilter && !isStage && sec.ticketTypeName !== this.activeTierFilter;
            const cx = sec.posX + sec.width / 2;
            const cy = sec.posY + sec.height / 2;
            const rotRad = (Number(sec.rotation || 0) * Math.PI) / 180;

            ctx.save();
            ctx.globalAlpha = dimmed ? 0.25 : 1;
            ctx.fillStyle = isStage ? '#334155' : (isStanding ? (sec.color || '#3b82f6') + '44' : 'rgba(30, 41, 59, 0.72)');
            ctx.strokeStyle = standingQty > 0 ? '#2dc275' : (isStage ? '#64748b' : (sec.color || '#475569'));
            ctx.lineWidth = standingQty > 0 ? 3 : 1.5;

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
                if (sec.shapeType === 'STAGE_T' && isStage) {
                    const w = sec.width, h = sec.height, x = sec.posX, y = sec.posY;
                    ctx.beginPath();
                    ctx.moveTo(x, y); ctx.lineTo(x + w, y);
                    ctx.lineTo(x + w, y + h * 0.52); ctx.lineTo(x + w * 0.62, y + h * 0.52);
                    ctx.lineTo(x + w * 0.62, y + h); ctx.lineTo(x + w * 0.38, y + h);
                    ctx.lineTo(x + w * 0.38, y + h * 0.52); ctx.lineTo(x, y + h * 0.52);
                    ctx.closePath();
                    ctx.fill(); ctx.stroke();
                } else if (sec.shapeType === 'ARC' && isStage) {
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

            if (!isMinimap) {
                ctx.fillStyle = '#f1f5f9';
                ctx.font = 'bold 13px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(sec.name, cx, isStage || isStanding ? cy : sec.posY + 18);
                if (isStanding) {
                    ctx.fillStyle = standingQty > 0 ? '#2dc275' : '#cbd5e1';
                    ctx.font = '12px sans-serif';
                    const sub = standingQty > 0 ? `Đang chọn ${standingQty} vé` : `Còn ${sec.remainingCapacity} chỗ`;
                    ctx.fillText(sub, cx, cy + 20);
                }
            }
            ctx.restore();
        }

        for (const s of seats) {
            const isSelected = this.selectedSeats.has(s.id);
            const dimmed = this.activeTierFilter && (s.ticketTypeName || s.seatType) !== this.activeTierFilter;
            const r = s.radius || 14;
            let fill = s.color || '#64748b';
            let stroke = '#0f172a';

            if (isSelected) {
                fill = '#2dc275';
                stroke = '#ffffff';
            } else if (s.status === 'BOOKED') {
                fill = '#ef4444';
            } else if (s.status === 'BLOCKED') {
                fill = '#475569';
            } else if (s.status === 'HELD' && !s.heldByCurrentUser) {
                fill = '#f97316';
            }

            ctx.save();
            ctx.globalAlpha = dimmed ? 0.2 : 1;
            ctx.beginPath();
            ctx.arc(s.posX, s.posY, r, 0, Math.PI * 2);
            ctx.fillStyle = fill;
            ctx.fill();
            ctx.lineWidth = isSelected || (this.hoveredSeat && this.hoveredSeat.id === s.id) ? 2.5 : 1.2;
            ctx.strokeStyle = stroke;
            ctx.stroke();

            if (!isMinimap && this.cam.k >= 0.48) {
                ctx.fillStyle = '#ffffff';
                ctx.font = 'bold 9px sans-serif';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                const label = isSelected ? '✓' : (s.seatCode.length <= 4 ? s.seatCode : `${s.rowLabel || ''}${s.seatLabel || ''}`);
                ctx.fillText(label, s.posX, s.posY);
            }
            ctx.restore();
        }
    }

    drawMinimap() {
        const mini = document.getElementById('tb-minimap');
        const main = document.getElementById('tb-main-canvas');
        if (!mini || !main || !this.seatMap) return;
        const ctx = mini.getContext('2d');
        const mw = mini.width;
        const mh = mini.height;
        const vw = this.seatMap.viewportWidth || 1200;
        const vh = this.seatMap.viewportHeight || 800;
        const scale = Math.min(mw / vw, mh / vh) * 0.9;

        ctx.clearRect(0, 0, mw, mh);
        ctx.save();
        ctx.translate((mw - vw * scale) / 2, (mh - vh * scale) / 2);
        ctx.scale(scale, scale);
        this.renderScene(ctx, true);

        const dpr = window.devicePixelRatio || 1;
        const viewW = (main.width / dpr) / this.cam.k;
        const viewH = (main.height / dpr) / this.cam.k;
        const viewX = -this.cam.x / this.cam.k;
        const viewY = -this.cam.y / this.cam.k;
        ctx.strokeStyle = '#2dc275';
        ctx.lineWidth = 2 / scale;
        ctx.strokeRect(viewX, viewY, viewW, viewH);
        ctx.restore();
    }
}

// Backward-compatible SeatPicker wrapper for any legacy callers
class SeatPicker {
    constructor(containerId, onSeatSelected) {
        this.viewer = new TicketboxSeatMapViewer(containerId, {
            onSelectionChange: ({ seats }) => {
                this.selectedSeat = seats[0] || null;
                if (onSeatSelected) onSeatSelected(this.selectedSeat);
            }
        });
        this.selectedSeat = null;
    }
    render(seats) {
        this.viewer.render({ viewportWidth: 1000, viewportHeight: 640, ticketTypes: [], sections: [], seats });
    }
    getSelectedSeat() { return this.selectedSeat; }
}
