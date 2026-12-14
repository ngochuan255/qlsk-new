# Continuation contract for UC14 and UC16

Date: 2026-11-07. Extend the existing Word report with screen design, screen class diagrams and communication diagrams, under c, d, e of 3.4.3 and 3.4.4. Do not change application code or live records.

Retained base: D:\QLSK\docs\report-uc14-uc16\Noi_dung_UC14_UC16.docx
SHA256: 48461e105f768952d6f42891fbad0597af7f5732aa11a7bd018e87eeb932713f
Retained original style authority: C:\Users\Lenovo\Downloads\Báo Cáo Đồ Án Chuyên Ngành (2).docx
Original SHA256: 8e944b0e194dd1b725db4f6beca75e2cdc6622e56f9ef488095280739436523e
Prior retained render: work/final-render-3, 8 pages. The older distillation in work/artifact.md remains the style source; the base has been renamed since that delivery.

## Preserved style and contents

Keep every existing paragraph and four original figures byte-identical in word/document.xml. Insert only before the existing 3.4.4 heading and before the final sectPr. Keep section geometry (A4 portrait, top/bottom 1418, left 1985, right 1134 twips), styles, headers/footers, numbering, settings and all other package members unchanged. Add only document relationships and new PNG parts.
Clone existing body TNR 14pt, 1.5 lines; clone a/b paragraph style for c/d/e. New explanatory tables use TNR 11.5pt, 1.12 lines, light gray borders, pale blue header, repeat header, cell padding, no fixed row height. Captions are centered TNR 12pt.
No cover/title page is added. Retain literal numbering. Each full screen/class/communication figure and its heading is kept together. Diagram bodies remain blue with black association/message lines, like the supplied reference.

## New content slots

UC14 c: event registration list mockup, QR modal valid/cancelled alternatives, component table and state rules.
UC14 d: screen classes for main page, local filters, table and QR dialog; composition links for contained view components. These are design responsibilities mapped to existing HTML/JS functions, not a claim that named JavaScript classes already exist.
UC14 e: UML communication diagram with named object instances, numbered/guarded messages and return-to-list interaction. Opening a QR uses cached ticket data, not a second backend request.
UC16 c: station/select/camera/manual entry mockup, inline success/error results, component table and state rules.
UC16 d: station, event selector, QR scanner, manual input and result panel screen classes.
UC16 e: communication diagram for event selection, camera callback/manual token, shared handler, API response and inline result. Result is a panel in the same screen, not a new page. Client isProcessing is local throttling, not server duplicate enforcement.

Four original vector screen mockups reproduce actual controls/labels and current indigo palette. They use clearly marked demonstration data and a real QR encoding a DEMO token, not a live ticket. Four new UML figures are editable SVG with numbered messages for collaboration (no lifelines or time axis). Figure source and renderer retained in this directory. Four old UML figures remain unchanged.

## Current evidence

Read static/registered-events.html (loadRegisteredEvents/filterEvents/renderTable/viewQrModal/closeQrModal), static/organizer/checkin.html (loadOrganizerEvents/processCheckInToken/checkInManual/startScanner/stopScanner), RegistrationService and CheckInService on 2026-11-07. Current ownership/time-check omissions are unchanged; no new claim is made about them. UI search/filter/QR modal and scanner result panel behavior are documented as observed in source. Adjacent Chi Tiet/Huy actions are identified as neighboring use cases.

## Render and verification

Use the current bundled Python/Node runtime. Windows has no bundled LibreOffice; use the retained native Word read-only conversion adapter updated to packaged render_docx.py 26.1105.12137 and bundled Poppler. Do not use Word to save the DOCX.
Verify source hashes, preserved package members, original paragraph/figure nodes, exactly two c/d/e sets, four class/communication figures and four mockups, section geometry, meaningful state mappings, and every final rendered page. Keep QA PNG/PDF in work only. Output: one completed DOCX, plus offline diagram/source viewing assets.
