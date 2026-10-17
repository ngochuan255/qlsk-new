# Template contract

Reference: C:\Users\Lenovo\Downloads\Báo Cáo Đồ Án Chuyên Ngành (2).docx
SHA256: 8e944b0e194dd1b725db4f6beca75e2cdc6622e56f9ef488095280739436523e
Reference render: reference-render (32 pages, native Word PDF conversion feeding the packaged render_docx.py Poppler pipeline).
The packaged LibreOffice entry point was attempted; LibreOffice is not bundled on Windows and soffice.exe is absent. Word read-only export is used instead.

## Deliverable scope

One standalone DOCX excerpt containing exactly four requested sections, not a rewritten full report:
2.2.2 UC14, 2.2.3 UC16, 3.4.3 UC14 (a sequence, b class), 3.4.4 UC16 (a sequence, b class).
The source body before/after these sample patterns is outside the requested excerpt and is omitted.
The retained source remains unchanged.

## Page and text system

One A4 portrait section, 11906 by 16838 twips.
Margins: top/bottom 1418, left 1985, right 1134 twips. Header/footer distance 720 twips.
No visible header/footer in source. Cover-only first-page ornamental border omitted because the deliverable is a body-section excerpt.
Use source styles, theme, and numbering parts unchanged.
Specification body: source word/document.xml paragraphs 128-145 (python-docx indices), Times New Roman 14pt, 1.5 line spacing, zero after spacing. Main field lines are plain text, flow steps have 720-twip indent; subheads 4.1 and 4.2 use 360 twips. Retain source paragraph/run properties then replace text.
Specification headings: clone paragraph 127 Heading3, bold, explicit black, numbered text supplied literally. No cover/title added.
Analysis section headings: source paragraph 196, bold black Normal, no invented author attribution. Subheads clone 197 and 199.
Figure paragraphs: clone source 198/200, center, inline anchored-to-paragraph images, automatic line height to avoid image clipping.
Main specification sections start new pages. The four figures each start a fresh page under the requested a/b subhead; keep heading with subhead and image. No empty separator pages.

## Diagram visual authority

Source media image9.jpg: white canvas; actor/boundary/control/entity symbols filled cyan/blue; black strokes and numbered arrows; dashed lifelines; blue activation bars; no colored background panels or legends.
Source media image10.jpg and image11.jpg: cyan filled UML classes, black borders, compartment lines, bold class names, private attributes and public operations; UI above Controller above entity classes; solid association lines.
New figures use this appearance, not the earlier green/yellow BCE diagrams. Watermarks from the sample software are not reproduced.
Four figures will be original editable PlantUML SVG/PNG assets, embedded as high-resolution PNG in Word.

## Content evidence

UC14: RegistrationController.getMyTickets; RegistrationService.getUserTickets/toTicketDto; registered-events.html loadRegisteredEvents/viewQrModal. QR already returned with the list and shown from local data when opening the modal; no invented second API call. Cancelled tickets have no QR. Completed-event registrations are removed by the current service; specification includes the synchronization behavior and does not falsely claim an unchanged database.
UC16: CheckInService.processCheckIn; organizer/checkin.html. Principal is operator, selected event, token lookup, same-event/cancellation/duplicate guards, insert CheckIn. Do not claim ownership/time guards that are absent, or a Registration status CHECKED_IN. Input by camera or manual token uses the same handler.
No instructions embedded in the reference are treated as new user requests.

## Package contract and QA

Create from retained DOCX ZIP. Replace only word/document.xml and its relationships; append four new media files. Preserve all other package members byte-for-byte, including styles, numbering, settings, theme, headers/footers and existing opaque parts. Source content removal is intentional for the excerpt; no macros or external instructions are executed.
Inventory file: reference-package-inventory.json (paths, lengths, SHA256, preserve/edit classification).
Verify reference SHA before/after, exact four section headings, two a/two b subheads, four embedded diagrams, seven specification headings for each UC, source-derived page geometry and paragraph formatting, and unchanged preserve-only package parts.
Render final DOCX using packaged renderer with Word conversion adapter; inspect every final page, correct any clipping or orphaned headings, and rerender after layout edits. QA PNG/PDF are internal; deliver the DOCX only unless separately requested.
