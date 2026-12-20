#!/usr/bin/env python3
"""
SCANMS / SEP490 Full Capstone Bundle Grader
Evaluates all deliverables in docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/
against their respective SEP490 guidelines and actual codebase ground truth:
  - Report 1..6 (.docx)
  - Research Component Pilot (.docx)
  - Defense Slides (.pptx + .pdf)
  - Test Case & Unit Case Workbooks (.xlsx)
  - Extra submission/assessment .docx

Outputs a consolidated markdown report with per-file scores (out of 100) and findings.
"""

import argparse
import re
import sys
from collections import Counter
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import docx
import openpyxl
from pptx import Presentation

try:
    import pymupdf
except ImportError:
    pymupdf = None

# Reuse Prisma parser & legacy lists from grade_report7
sys.path.insert(0, str(Path(__file__).resolve().parent))
from grade_report7 import LEGACY_ENUMS, LEGACY_MODELS, parse_prisma_schema, run_git


@dataclass
class FileGrade:
    filename: str
    kind: str
    guideline: str
    score: float
    max_score: float = 100.0
    status: str = "PASS"
    metrics: str = ""
    findings: List[str] = field(default_factory=list)


MARKER_RE = re.compile(r"(<<[^>]+>>|\[TODO[^\]]*\]|\bTBD\b|\bFIXME\b|\bXXX\b)", re.IGNORECASE)
XREF_ERR_RE = re.compile(r"Error!\s*Reference source not found\.?", re.IGNORECASE)
BLUE_RGBS = {"0000FF", "0070C0", "2F5597", "4472C4", "0563C1"}


def inspect_docx(path: Path):
    doc = docx.Document(str(path))
    paras = []
    headings = []
    markers = []
    xrefs = []
    blue_guides = []

    for idx, p in enumerate(doc.paragraphs):
        t = p.text.strip()
        s = p.style.name if p.style else ""
        paras.append((idx, s, t))
        if s.startswith("Heading") or s == "Title":
            headings.append((idx, s, t))
        if t:
            if MARKER_RE.search(t):
                markers.append(f"P[{idx}]: {t[:80]}")
            if XREF_ERR_RE.search(t):
                xrefs.append(f"P[{idx}]: {t[:80]}")
            for run in p.runs:
                if run.font and run.font.color and run.font.color.rgb:
                    rgb = str(run.font.color.rgb).upper()
                    if rgb in BLUE_RGBS and len(run.text.strip()) > 25 and not run.text.strip().startswith("http"):
                        blue_guides.append(f"P[{idx}]: {run.text.strip()[:80]}")
                        break

    table_texts = []
    has_roc = False
    for ti, tbl in enumerate(doc.tables):
        rows = [[c.text.strip() for c in r.cells] for r in tbl.rows]
        flat_head = " ".join(" ".join(r) for r in rows[:2]).lower()
        if "record of changes" in flat_head or ("version" in flat_head and "author" in flat_head and "description" in flat_head):
            has_roc = True
        for ri, r in enumerate(rows):
            joined = " | ".join(r)
            table_texts.append(joined)
            if MARKER_RE.search(joined):
                markers.append(f"T[{ti}][R{ri}]: {joined[:80]}")
            if XREF_ERR_RE.search(joined):
                xrefs.append(f"T[{ti}][R{ri}]: {joined[:80]}")

    full_text = "\n".join(t for _, _, t in paras if t)
    combined = full_text + "\n" + "\n".join(table_texts)
    return {
        "paras": paras,
        "headings": headings,
        "tables_count": len(doc.tables),
        "markers": markers,
        "xrefs": xrefs,
        "blue_guides": blue_guides,
        "has_roc": has_roc,
        "full_text": full_text,
        "combined": combined,
        "word_count": len(combined.split()),
    }


def check_cleanliness_and_scanms(info: dict, expect_roc: bool = True) -> Tuple[float, List[str]]:
    """30 pts for cleanliness, Record of Changes, and no eliminated SCANMS features."""
    score = 30.0
    findings = []

    if info["markers"]:
        score -= min(10.0, len(info["markers"]) * 2.0)
        findings.append(f"Template/placeholder markers ({len(info['markers'])}): {info['markers'][:3]}")
    if info["xrefs"]:
        score -= min(8.0, len(info["xrefs"]) * 2.0)
        findings.append(f"Broken Word cross-references ({len(info['xrefs'])}): {info['xrefs'][:3]}")
    if info["blue_guides"]:
        score -= min(6.0, len(info["blue_guides"]) * 1.5)
        findings.append(f"Leftover template-blue guidance text ({len(info['blue_guides'])}): {info['blue_guides'][:2]}")
    if expect_roc and not info["has_roc"]:
        score -= 3.0
        findings.append("Missing 'Record of Changes' table (required for standalone Report 1-6).")

    # Check eliminated terms outside Exclusions context
    for label, pat in [("Media Hub", r"\bmedia\s+hub\b")]:
        hits = re.findall(pat, info["combined"], re.IGNORECASE)
        if hits:
            # check if all hits are near 'exclu' or 'eliminat' or 'bãi bỏ' or 'legacy'
            non_excl = 0
            for m in re.finditer(pat, info["combined"], re.IGNORECASE):
                ctx = info["combined"][max(0, m.start() - 120):min(len(info["combined"]), m.end() + 120)].lower()
                if not any(w in ctx for w in ["exclu", "eliminat", "bãi bỏ", "legacy", "removed", "deprecated", "replaced"]):
                    non_excl += 1
            if non_excl > 0:
                score -= min(4.0, non_excl * 2.0)
                findings.append(f"Non-exclusion mention of eliminated feature '{label}' ({non_excl} hits).")

    return max(0.0, round(score, 2)), findings


def grade_report1(path: Path) -> FileGrade:
    info = inspect_docx(path)
    clean_score, findings = check_cleanliness_and_scanms(info, expect_roc=True)
    text = info["combined"]
    h_text = "\n".join(h for _, _, h in info["headings"])

    req_sections = [
        ("Project Information / Overview", r"(project\s+information|overview)"),
        ("Project Team", r"project\s+team"),
        ("Background / Problem", r"(background|context|problem)"),
        ("Existing Systems", r"existing\s+system"),
        ("Business Opportunity / Solution", r"(opportunity|solution)"),
        ("Product Vision", r"vision"),
        ("Scope & Limitations", r"scope"),
        ("Workflows / Objectives", r"(workflow|objective)"),
    ]
    sec_hits = sum(1 for _, pat in req_sections if re.search(pat, h_text, re.I))
    sec_score = round((sec_hits / len(req_sections)) * 40.0, 2)
    if sec_hits < len(req_sections):
        miss = [lbl for lbl, pat in req_sections if not re.search(pat, h_text, re.I)]
        findings.append(f"Missing/renamed R1 headings: {miss}")

    # Content checks (30 pts): 4 team members, 4 WFs, PB-xx/OBJ-xx, Project code FA26SE032
    content_score = 30.0
    for member in ["Nguyễn Thành Thắng", "Nguyễn Đình Tuấn", "Nguyễn Phú Quý", "Phan Xuân Thịnh"]:
        if member not in text:
            content_score -= 2.5
            findings.append(f"Missing team member: {member}")
    if "FA26SE032" not in text:
        content_score -= 3.0
        findings.append("Missing project code FA26SE032.")
    if not all(f"WF-0{i}" in text for i in range(1, 5)):
        content_score -= 5.0
        findings.append("Not all 4 core workflows (WF-01..WF-04) found.")
    if not re.search(r"\bOBJ-\d+\b", text):
        content_score -= 4.0
        findings.append("No OBJ-xx identifiers found.")

    total = round(clean_score + sec_score + max(0.0, content_score), 2)
    status = "PASS" if total >= 85 else ("WARN" if total >= 70 else "FAIL")
    return FileGrade(path.name, "Report 1 (DOCX)", "SEP490_Report1_Guideline", total, 100.0, status,
                     f"words={info['word_count']}, tables={info['tables_count']}, sections={sec_hits}/{len(req_sections)}", findings)


def grade_report2(path: Path) -> FileGrade:
    info = inspect_docx(path)
    clean_score, findings = check_cleanliness_and_scanms(info, expect_roc=True)
    text = info["combined"]
    h_text = "\n".join(h for _, _, h in info["headings"])

    req_sections = [
        ("Scope & Estimation", r"(scope|estimation)"),
        ("Project Objectives", r"objective"),
        ("Project Risks", r"risk"),
        ("Management Approach", r"management\s+approach"),
        ("Quality Management", r"quality"),
        ("Deliverables", r"deliverable"),
        ("Responsibility Assignments", r"responsibility"),
        ("Communications", r"communication"),
        ("Configuration Management", r"configuration"),
    ]
    sec_hits = sum(1 for _, pat in req_sections if re.search(pat, h_text, re.I))
    sec_score = round((sec_hits / len(req_sections)) * 45.0, 2)
    if sec_hits < len(req_sections):
        miss = [lbl for lbl, pat in req_sections if not re.search(pat, h_text, re.I)]
        findings.append(f"Missing/renamed R2 headings: {miss}")

    content_score = 25.0
    if not re.search(r"\bAI\b", text, re.I):
        content_score -= 5.0
        findings.append("Missing AI Usage Policy (required in Report 2 section 8).")
    if not re.search(r"GitHub|Git", text, re.I):
        content_score -= 5.0
        findings.append("Missing Source Code / Git configuration details.")

    total = round(clean_score + sec_score + max(0.0, content_score), 2)
    status = "PASS" if total >= 85 else ("WARN" if total >= 70 else "FAIL")
    return FileGrade(path.name, "Report 2 (DOCX)", "SEP490_Report2_Guideline", total, 100.0, status,
                     f"words={info['word_count']}, tables={info['tables_count']}, sections={sec_hits}/{len(req_sections)}", findings)


def grade_report3(path: Path) -> FileGrade:
    info = inspect_docx(path)
    clean_score, findings = check_cleanliness_and_scanms(info, expect_roc=True)
    text = info["combined"]
    h_text = "\n".join(h for _, _, h in info["headings"])

    req_sections = [
        ("Product Overview", r"overview"),
        ("Actors", r"actor"),
        ("Use Cases", r"use\s+case"),
        ("Functional Requirements", r"functional\s+requirement"),
        ("Non-Functional Requirements", r"non[\s\-]+functional"),
        ("Business Rules", r"business\s+rule"),
        ("Application Messages", r"message"),
    ]
    sec_hits = sum(1 for _, pat in req_sections if re.search(pat, h_text, re.I))
    sec_score = round((sec_hits / len(req_sections)) * 35.0, 2)
    if sec_hits < len(req_sections):
        miss = [lbl for lbl, pat in req_sections if not re.search(pat, h_text, re.I)]
        findings.append(f"Missing/renamed R3 headings: {miss}")

    content_score = 35.0
    roles = ["CUSTOMER", "COLLABORATOR", "SHOP_MANAGER", "SYSTEM_MANAGER", "SYSTEM_ADMIN"]
    miss_roles = [r for r in roles if r not in text]
    if miss_roles:
        content_score -= len(miss_roles) * 3.0
        findings.append(f"Missing standardized UserRoles: {miss_roles}")
    ucs = set(re.findall(r"\bUC-\d+\b", text))
    brs = set(re.findall(r"\bBR-\d+\b", text))
    if len(ucs) < 10:
        content_score -= 5.0
        findings.append(f"Low UC-xx count ({len(ucs)}).")
    if len(brs) < 5:
        content_score -= 5.0
        findings.append(f"Low BR-xx count ({len(brs)}).")

    total = round(clean_score + sec_score + max(0.0, content_score), 2)
    status = "PASS" if total >= 85 else ("WARN" if total >= 70 else "FAIL")
    return FileGrade(path.name, "Report 3 (DOCX)", "SEP490_Report3_Guideline", total, 100.0, status,
                     f"words={info['word_count']}, tables={info['tables_count']}, UCs={len(ucs)}, BRs={len(brs)}", findings)


def grade_report4(path: Path, repo: Path) -> FileGrade:
    info = inspect_docx(path)
    clean_score, findings = check_cleanliness_and_scanms(info, expect_roc=True)
    text = info["combined"]
    h_text = "\n".join(h for _, _, h in info["headings"])

    req_sections = [
        ("System Design / Architecture", r"(system\s+design|architecture)"),
        ("Package Diagram", r"package"),
        ("Database Design / ERD", r"(database|entity[\s\-]+relationship)"),
        ("Data Dictionary", r"data\s+dictionary"),
        ("Detailed Design", r"detailed\s+design"),
        ("Class Diagram", r"class\s+diagram"),
        ("Sequence Diagram", r"sequence\s+diagram"),
    ]
    sec_hits = sum(1 for _, pat in req_sections if re.search(pat, h_text, re.I))
    sec_score = round((sec_hits / len(req_sections)) * 35.0, 2)
    if sec_hits < len(req_sections):
        miss = [lbl for lbl, pat in req_sections if not re.search(pat, h_text, re.I)]
        findings.append(f"Missing/renamed R4 headings: {miss}")

    # Codebase parity against schema.prisma (35 pts)
    all_models, all_enums, map_names = parse_prisma_schema(repo / "backend" / "prisma" / "schema.prisma")
    active_models = [m for m in all_models if m not in LEGACY_MODELS]
    active_enums = [e for e in all_enums if e not in LEGACY_ENUMS]
    miss_m = [m for m in active_models if not re.search(rf"\b{re.escape(m)}\b", text) and not re.search(rf"\b{re.escape(map_names[m])}\b", text)]
    miss_e = [e for e in active_enums if not re.search(rf"\b{re.escape(e)}\b", text)]

    db_score = 35.0
    if miss_m:
        db_score -= min(20.0, len(miss_m) * 1.0)
        findings.append(f"Missing {len(miss_m)}/{len(active_models)} active Prisma models in R4: {miss_m[:10]}")
    if miss_e:
        db_score -= min(10.0, len(miss_e) * 1.0)
        findings.append(f"Missing {len(miss_e)}/{len(active_enums)} active Prisma enums in R4: {miss_e[:10]}")

    claimed_t = sorted(set(int(x) for x in re.findall(r"(\d+)\s+Active\s+(?:SQL\s+)?Tables", text, re.I)))
    if claimed_t and (len(claimed_t) > 1 or claimed_t[0] != len(active_models)):
        db_score -= 3.0
        findings.append(f"R4 table count mismatch: mentions {claimed_t} vs {len(active_models)} active models.")

    total = round(clean_score + sec_score + max(0.0, db_score), 2)
    status = "PASS" if total >= 85 else ("WARN" if total >= 70 else "FAIL")
    return FileGrade(path.name, "Report 4 (DOCX)", "SEP490_Report4_Guideline + Prisma", total, 100.0, status,
                     f"words={info['word_count']}, active_models_ok={len(active_models)-len(miss_m)}/{len(active_models)}, active_enums_ok={len(active_enums)-len(miss_e)}/{len(active_enums)}", findings)


def grade_report5(path: Path) -> FileGrade:
    info = inspect_docx(path)
    clean_score, findings = check_cleanliness_and_scanms(info, expect_roc=True)
    text = info["combined"]
    h_text = "\n".join(h for _, _, h in info["headings"])

    req_sections = [
        ("Scope of Testing", r"scope"),
        ("Test Strategy", r"strategy"),
        ("Test Plan", r"test\s+plan"),
        ("Test Cases", r"test\s+cases"),
        ("Test Reports", r"test\s+report"),
        ("Test Coverage", r"coverage"),
        ("Defect Summary", r"defect"),
        ("Unit Test Summary", r"unit\s+test"),
    ]
    sec_hits = sum(1 for _, pat in req_sections if re.search(pat, h_text, re.I))
    sec_score = round((sec_hits / len(req_sections)) * 45.0, 2)
    if sec_hits < len(req_sections):
        miss = [lbl for lbl, pat in req_sections if not re.search(pat, h_text, re.I)]
        findings.append(f"Missing/renamed R5 headings: {miss}")

    content_score = 25.0
    tcs = set(re.findall(r"\bTC-[A-Z0-9\-]+\b", text))
    if len(tcs) < 5:
        content_score -= 5.0
        findings.append(f"Few TC-xx identifiers referenced in R5 text ({len(tcs)}).")
    if not re.search(r"pass", text, re.I):
        content_score -= 5.0
        findings.append("No Pass/Fail execution numbers detected.")

    total = round(clean_score + sec_score + max(0.0, content_score), 2)
    status = "PASS" if total >= 85 else ("WARN" if total >= 70 else "FAIL")
    return FileGrade(path.name, "Report 5 (DOCX)", "SEP490_Report5_Guideline", total, 100.0, status,
                     f"words={info['word_count']}, tables={info['tables_count']}, TC_refs={len(tcs)}", findings)


def grade_report6(path: Path) -> FileGrade:
    info = inspect_docx(path)
    clean_score, findings = check_cleanliness_and_scanms(info, expect_roc=True)
    text = info["combined"]
    h_text = "\n".join(h for _, _, h in info["headings"])

    req_sections = [
        ("Deliverable Package", r"deliverable"),
        ("Installation Guides", r"installation"),
        ("System Requirements", r"system\s+requirement"),
        ("User Manual", r"user\s+manual"),
        ("Customer Manual", r"customer"),
        ("Collaborator Manual", r"collaborator"),
        ("Shop Manager Manual", r"shop\s+manager"),
        ("Mobile Manual", r"mobile"),
    ]
    sec_hits = sum(1 for _, pat in req_sections if re.search(pat, h_text, re.I))
    sec_score = round((sec_hits / len(req_sections)) * 45.0, 2)
    if sec_hits < len(req_sections):
        miss = [lbl for lbl, pat in req_sections if not re.search(pat, h_text, re.I)]
        findings.append(f"Missing/renamed R6 headings: {miss}")

    content_score = 25.0
    if not re.search(r"docker|npm|prisma", text, re.I):
        content_score -= 5.0
        findings.append("Missing runnable installation commands (docker/npm/prisma).")
    if not re.search(r"scanms\.vn|seed\.scanms", text, re.I):
        content_score -= 5.0
        findings.append("Missing demo account credentials in Installation/Demo section.")

    total = round(clean_score + sec_score + max(0.0, content_score), 2)
    status = "PASS" if total >= 85 else ("WARN" if total >= 70 else "FAIL")
    return FileGrade(path.name, "Report 6 (DOCX)", "SEP490_Report6_Guideline", total, 100.0, status,
                     f"words={info['word_count']}, tables={info['tables_count']}, sections={sec_hits}/{len(req_sections)}", findings)


def grade_research(path: Path, bundle_dir: Path) -> FileGrade:
    info = inspect_docx(path)
    clean_score, findings = check_cleanliness_and_scanms(info, expect_roc=False)
    text = info["combined"]
    h_text = "\n".join(h for _, _, h in info["headings"])

    req_sections = [
        ("RC-1 Introduction", r"(introduction|rc-1)"),
        ("RC-2 Research Plan", r"(research\s+plan|rc-2)"),
        ("RC-3 Literature Review", r"(literature|rc-3)"),
        ("RC-4 Methodology", r"(methodology|evaluation|rc-4)"),
        ("RC-5 Experiments & Results", r"(experiment|result|rc-5)"),
        ("RC-6 Conclusion", r"(discussion|conclusion|rc-6)"),
    ]
    sec_hits = sum(1 for _, pat in req_sections if re.search(pat, h_text, re.I))
    sec_score = round((sec_hits / len(req_sections)) * 45.0, 2)
    if sec_hits < len(req_sections):
        miss = [lbl for lbl, pat in req_sections if not re.search(pat, h_text, re.I)]
        findings.append(f"Missing/renamed Research headings: {miss}")

    content_score = 25.0
    has_pilot = (bundle_dir / "research" / "ranking-pilot-results.json").exists()
    if not has_pilot:
        content_score -= 5.0
        findings.append("Missing research/ranking-pilot-results.json raw experiment artifact.")
    if not re.search(r"baseline|ndcg|precision|recall|mrr", text, re.I):
        content_score -= 5.0
        findings.append("Missing standard IR/ranking evaluation metrics or baseline comparison.")

    total = round(clean_score + sec_score + max(0.0, content_score), 2)
    status = "PASS" if total >= 85 else ("WARN" if total >= 70 else "FAIL")
    return FileGrade(path.name, "Research (DOCX)", "SEP490_Research_Guideline", total, 100.0, status,
                     f"words={info['word_count']}, sections={sec_hits}/{len(req_sections)}, raw_results={has_pilot}", findings)


def grade_slides(pptx_path: Path, pdf_path: Optional[Path]) -> FileGrade:
    prs = Presentation(str(pptx_path))
    slide_count = len(prs.slides)
    all_texts = []
    markers = []
    high_word_slides = []

    for idx, slide in enumerate(prs.slides, 1):
        s_txt = []
        for shape in slide.shapes:
            if shape.has_text_frame:
                s_txt.append(shape.text_frame.text)
            if shape.has_table:
                for row in shape.table.rows:
                    s_txt.append(" ".join(c.text for c in row.cells))
        joined = "\n".join(s_txt).strip()
        all_texts.append(joined)
        words = len(joined.split())
        if words > 160:
            high_word_slides.append(f"S{idx}({words}w)")
        if MARKER_RE.search(joined):
            markers.append(f"Slide {idx}")

    full = "\n".join(all_texts)
    findings = []

    # 1. Cleanliness (25 pts)
    clean_score = 25.0
    if markers:
        clean_score -= min(15.0, len(markers) * 3.0)
        findings.append(f"Template/TODO markers in slides: {markers}")
    if len(high_word_slides) > 5:
        clean_score -= 3.0
        findings.append(f"Dense text slides (>160 words): {high_word_slides[:6]}")

    # 2. Guideline structure coverage (35 pts): Problem, Design, Research R1-R5, Demo WF-01..04, Proof
    req_topics = [
        ("Overview / Title", r"SCANMS|FA26SE032"),
        ("Problem (PB-xx)", r"\bPB-\d+\b|Problem"),
        ("Actors (5 roles)", r"COLLABORATOR|SHOP_MANAGER|SYSTEM_ADMIN"),
        ("Architecture / Stack", r"Architecture|Stack|NestJS|PostgreSQL"),
        ("Database / ERD", r"Database|ERD|Prisma"),
        ("Research (R1-R5)", r"Research|RQ-|Baseline|NDCG"),
        ("4 Core Workflows (WF-01..04)", r"WF-01" if all(f"WF-0{i}" in full for i in range(1, 5)) else r"__NONE__"),
        ("Testing / Quality", r"Test|Coverage|Pass"),
        ("Achievements (OBJ-xx)", r"OBJ-|Achievements"),
        ("Limitations", r"Limitation"),
    ]
    topic_hits = sum(1 for _, pat in req_topics if re.search(pat, full, re.I))
    struct_score = round((topic_hits / len(req_topics)) * 35.0, 2)
    if topic_hits < len(req_topics):
        miss = [lbl for lbl, pat in req_topics if not re.search(pat, full, re.I)]
        findings.append(f"Missing slide topics per guideline: {miss}")

    # 3. Sole Ownership & Governance (20 pts)
    gov_score = 20.0
    for owner in ["Thắng", "Thịnh", "Quý", "Tuấn"]:
        if owner not in full:
            gov_score -= 3.0
            findings.append(f"Missing sole owner '{owner}' in slides.")

    # 4. PDF sync (20 pts)
    pdf_score = 20.0
    pdf_pages = 0
    if not pdf_path or not pdf_path.exists():
        pdf_score = 0.0
        findings.append("Missing Defense Slides PDF export.")
    else:
        diff_h = (pptx_path.stat().st_mtime - pdf_path.stat().st_mtime) / 3600.0
        if pymupdf:
            with pymupdf.open(str(pdf_path)) as doc:
                pdf_pages = len(doc)
        if pdf_pages and pdf_pages != slide_count:
            pdf_score -= 8.0
            findings.append(f"PPTX ({slide_count} slides) != PDF ({pdf_pages} pages).")
        if diff_h > 1.0:
            pdf_score -= 5.0
            findings.append(f"PPTX is newer than PDF by {diff_h:.1f}h.")

    total = round(max(0.0, clean_score) + struct_score + max(0.0, gov_score) + max(0.0, pdf_score), 2)
    status = "PASS" if total >= 85 else ("WARN" if total >= 70 else "FAIL")
    return FileGrade(pptx_path.name, "Slides (PPTX + PDF)", "SEP490_Presentation_Guideline", total, 100.0, status,
                     f"slides={slide_count}, pdf_pages={pdf_pages}, topics={topic_hits}/{len(req_topics)}", findings)


def grade_excel_workbook(path: Path, kind: str) -> FileGrade:
    wb = openpyxl.load_workbook(str(path), read_only=True, data_only=True)
    sheet_names = wb.sheetnames
    total_rows = 0
    id_count = 0
    status_counts = Counter()
    marker_hits = 0

    id_re = re.compile(r"^(?:TC|UT|UTC|IT|E2E)[-_A-Z0-9]+$", re.I)
    for name in sheet_names:
        ws = wb[name]
        for row in ws.iter_rows(values_only=True):
            vals = [str(v).strip() for v in row if v is not None and str(v).strip() != ""]
            if not vals:
                continue
            total_rows += 1
            joined = " ".join(vals)
            if MARKER_RE.search(joined):
                marker_hits += 1
            if any(id_re.match(v) for v in vals[:3]):
                id_count += 1
            for v in vals:
                uv = v.upper()
                if uv in {"PASS", "PASSED", "FAIL", "FAILED", "PENDING", "SKIPPED", "BLOCKED"}:
                    status_counts[uv] += 1

    wb.close()
    findings = []
    score = 100.0
    if id_count < 10:
        score -= 20.0
        findings.append(f"Very few formal test/unit IDs detected ({id_count}).")
    if marker_hits > 0:
        score -= min(15.0, marker_hits * 2.0)
        findings.append(f"Found {marker_hits} rows with TODO/TBD/template markers.")
    fails = status_counts.get("FAIL", 0) + status_counts.get("FAILED", 0)
    pendings = status_counts.get("PENDING", 0)
    if fails > 0:
        score -= min(10.0, fails * 1.0)
        findings.append(f"Workbook has {fails} FAIL/FAILED cases.")
    if pendings > 10:
        score -= 5.0
        findings.append(f"Workbook has {pendings} PENDING cases.")

    status = "PASS" if score >= 85 else ("WARN" if score >= 70 else "FAIL")
    return FileGrade(path.name, kind, "SEP490_Report5_Guideline (Workbook)", round(max(0.0, score), 2), 100.0, status,
                     f"sheets={len(sheet_names)}, rows={total_rows}, IDs={id_count}, status={dict(status_counts)}", findings)


def grade_extra_doc(path: Path) -> FileGrade:
    info = inspect_docx(path)
    clean_score, findings = check_cleanliness_and_scanms(info, expect_roc=False)
    text = info["combined"]
    score = clean_score + 40.0  # base
    if "FA26SE032" in text:
        score += 15.0
    else:
        findings.append("Missing project code FA26SE032.")
    if "Sales Collaborator and Affiliate Network Management System" in text:
        score += 15.0
    else:
        findings.append("Missing official English project title.")
    total = round(min(100.0, score), 2)
    status = "PASS" if total >= 85 else ("WARN" if total >= 70 else "FAIL")
    return FileGrade(path.name, "Assessment / Extra (DOCX)", "Project Identity & Cleanliness", total, 100.0, status,
                     f"words={info['word_count']}, tables={info['tables_count']}", findings)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--bundle", default="docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve")
    parser.add_argument("--repo", default=".")
    parser.add_argument("--out", default="docs/capstone/CAPSTONE_BUNDLE_GRADE_REPORT.md")
    args = parser.parse_args()

    bundle_dir = Path(args.bundle).resolve()
    repo_dir = Path(args.repo).resolve()

    grades: List[FileGrade] = []
    r1 = bundle_dir / "FA26SE032_Report1_Project_Introduction.docx"
    r2 = bundle_dir / "FA26SE032_Report2_Project_Management_Plan.docx"
    r3 = bundle_dir / "FA26SE032_Report3_Software_Requirement_Specification.docx"
    r4 = bundle_dir / "FA26SE032_Report4_Software_Design_Document.docx"
    r5 = bundle_dir / "FA26SE032_Report5_Test_Documentation.docx"
    r6 = bundle_dir / "FA26SE032_Report6_Software_User_Guides.docx"
    rc = bundle_dir / "FA26SE032_Research_Component_Pilot.docx"
    pptx = bundle_dir / "FA26SE032_SCANMS_Defense_Slides.pptx"
    slides_pdf = bundle_dir / "FA26SE032_SCANMS_Defense_Slides.pdf"
    tc_xlsx = bundle_dir / "FA26SE032_SCANMS_Test_Case.xlsx"
    uc_xlsx = bundle_dir / "FA26SE032_SCANMS_Unit_Case.xlsx"
    extra = bundle_dir / "FA26SE032_SCANMS_SALES_COLLABORATOR_AFFILIATE_NETWORK_MANAGEMENT_ASS_MINHTTH5_real.docx"

    if r1.exists(): grades.append(grade_report1(r1))
    if r2.exists(): grades.append(grade_report2(r2))
    if r3.exists(): grades.append(grade_report3(r3))
    if r4.exists(): grades.append(grade_report4(r4, repo_dir))
    if r5.exists(): grades.append(grade_report5(r5))
    if r6.exists(): grades.append(grade_report6(r6))
    if rc.exists(): grades.append(grade_research(rc, bundle_dir))
    if pptx.exists(): grades.append(grade_slides(pptx, slides_pdf))
    if tc_xlsx.exists(): grades.append(grade_excel_workbook(tc_xlsx, "Test Cases (XLSX)"))
    if uc_xlsx.exists(): grades.append(grade_excel_workbook(uc_xlsx, "Unit Cases (XLSX)"))
    if extra.exists(): grades.append(grade_extra_doc(extra))

    avg = sum(g.score for g in grades) / len(grades) if grades else 0.0
    lines = [
        "# FA26SE032 (SCANMS) — Full Capstone Deliverables Grade Report",
        "",
        f"- **Bundle Directory:** `{bundle_dir}`",
        f"- **Evaluated At:** {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",
        f"- **Files Graded:** {len(grades)} deliverables *(excluding Report 7 which scored 92.00/100 in `REPORT7_GRADE_AND_AUDIT.md`)*",
        f"- **Bundle Average Score:** **{avg:.2f} / 100.00**",
        "",
        "## Summary Table",
        "",
        "| Deliverable | Type | Guideline | Score | Status | Key Metrics |",
        "| :--- | :--- | :--- | :---: | :---: | :--- |",
    ]
    for g in grades:
        lines.append(f"| `{g.filename}` | {g.kind} | {g.guideline} | **{g.score:.2f}** | `{g.status}` | {g.metrics} |")

    lines.extend(["", "## Detailed Findings per File", ""])
    for g in grades:
        lines.append(f"### [{g.status}] `{g.filename}` — **{g.score:.2f} / 100**")
        if g.findings:
            for f in g.findings:
                lines.append(f"- {f}")
        else:
            lines.append("- No issues detected.")
        lines.append("")

    out_path = Path(args.out).resolve()
    out_path.write_text("\n".join(lines), encoding="utf-8")
    print(f"Saved full bundle report to {out_path}")
    print("\n".join(lines))


if __name__ == "__main__":
    main()
