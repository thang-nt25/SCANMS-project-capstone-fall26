import os, re, zipfile
import docx
from pptx import Presentation
from lxml import etree

R7_DOCX = r'c:\HW\CAPSTONE\docs\FA26SE032_HCM_GFA26SE032_Report7_Final_Project_Report\FA26SE032_SCANMS_Report7_Final_Project_Report_Official.docx'
OLD_PPTX = r'c:\HW\CAPSTONE\docs\Slides\FA26SE032_SCANMS_Defense_Slides.pptx'
OUT_DIR = r'c:\HW\CAPSTONE\docs\capstone\presentation_assets\r7_figures'
os.makedirs(OUT_DIR, exist_ok=True)

# Target figures to extract from Report 7 by Figure number
TARGET_FIGS = {
    2: 'fig002_context_diagram',
    5: 'fig005_kol_screen_flow',
    9: 'fig009_conceptual_erd',
    18: 'fig018_logical_erd_commissions',
    19: 'fig019_logical_erd_wallets_payouts',
    128: 'fig128_system_architecture_overview',
    130: 'fig130_backend_package_diagram',
    194: 'fig194_class_stage1_commission',
    195: 'fig195_seq_stage1_commission',
    200: 'fig200_class_withdrawal',
    201: 'fig201_seq_withdrawal',
    206: 'fig206_system_test_stats',
    207: 'fig207_automated_coverage_defects',
    208: 'fig208_unit_test_summary',
    237: 'fig237_web_kol_4bucket_wallet',
    245: 'fig245_web_shop_kol_hub',
    257: 'fig257_web_payout_10pct_pit',
    263: 'fig263_web_exec_ledger',
    274: 'fig274_mobile_kol_overview',
    279: 'fig279_mobile_chat_deal_card',
}

d = docx.Document(R7_DOCX)
rels = d.part.rels
NS = {
    'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
    'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
}

# Build list of (para_idx, image_rIds)
para_imgs = {}
for idx, p in enumerate(d.paragraphs):
    blips = p._element.findall('.//a:blip', NS)
    if blips:
        rids = [b.get(f'{{{NS["r"]}}}embed') for b in blips if b.get(f'{{{NS["r"]}}}embed')]
        if rids:
            para_imgs[idx] = rids

extracted = []
for idx, p in enumerate(d.paragraphs):
    t = p.text.strip()
    m = re.match(r'^Figure\s+(\d+)\s*:', t)
    if m:
        fnum = int(m.group(1))
        if fnum in TARGET_FIGS:
            # Image is usually in the preceding 1..3 paragraphs
            found_rid = None
            for back in range(1, 5):
                if (idx - back) in para_imgs:
                    found_rid = para_imgs[idx - back][-1]
                    break
            if found_rid and found_rid in rels:
                part = rels[found_rid].target_part
                ext = os.path.splitext(part.partname)[1] or '.png'
                out_path = os.path.join(OUT_DIR, f'{TARGET_FIGS[fnum]}{ext}')
                with open(out_path, 'wb') as wf:
                    wf.write(part.blob)
                extracted.append((fnum, os.path.basename(out_path), len(part.blob), t[:90]))
            else:
                print(f'WARN: No image found near Figure {fnum} (P{idx}): {t[:80]}')

print(f'=== EXTRACTED {len(extracted)} REPORT 7 FIGURES ===')
for row in extracted:
    print(' ', row)

# Also copy old_s05 & old_s09 from OLD_PPTX into OUT_DIR
prs = Presentation(OLD_PPTX)
for si, fname in [(5, 'old_s05_governance_commission_chart.png'), (9, 'old_s09_architecture_overview.png')]:
    s = prs.slides[si - 1]
    for sh in s.shapes:
        if sh.shape_type == 13 and sh.image.size[0] >= 1500:
            fp = os.path.join(OUT_DIR, fname)
            with open(fp, 'wb') as wf:
                wf.write(sh.image.blob)
            print('Copied from Old Slides:', fname, sh.image.size)

# Dump Slide 18 (Traceability Table) & Slide 12-17 BR rules from OLD_PPTX
print('\n=== OLD DEFENSE SLIDES BR MAPPING (S12-S18) ===')
for si in [12, 13, 14, 15, 16, 17, 18]:
    s = prs.slides[si - 1]
    print(f'\n--- OLD S{si} ---')
    for sh in s.shapes:
        if sh.has_table:
            t = sh.table
            for r in t.rows:
                print('  TBL:', ' | '.join(c.text.replace('\n', ' ').strip() for c in r.cells)[:220])
        elif sh.has_text_frame:
            txt = sh.text_frame.text.replace('\n', ' | ').strip()
            if any(k in txt for k in ['BR-', 'Trigger:', 'FLOW ', 'Sole Owner']):
                print('  TXT:', txt[:240])
