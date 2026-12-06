#!/usr/bin/env python3
"""
SCANMS / SEP490 Report 7 Automated Grader & Codebase Truth Verifier
Evaluates a Report 7 .docx (and checks .pdf sync) against:
  1. SEP490_Report7_Final_Project_Report_Guideline.docx (Structure, Format, Checklist)
  2. Cross-chapter consistency (IDs, traceability, numbering)
  3. Actual codebase ground truth (Prisma schema, backend/frontend/mobile files, git log, SCANMS rules)

Usage:
  python scripts/grade_report7.py \
    --docx "docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/FA26SE032_SCANMS_Report7_Final_Project_Report_Official.docx" \
    --pdf  "docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/FA26SE032_SCANMS_Report7_Final_Project_Report_Official.pdf" \
    --repo "." \
    --out  "docs/capstone/REPORT7_GRADE_AND_AUDIT.md"
"""

import argparse
import os
import re
import subprocess
import sys
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from typing import Dict, List, Optional, Set, Tuple

import docx
from docx.oxml.ns import qn

try:
    import pymupdf
except ImportError:
    pymupdf = None


@dataclass
class CheckResult:
    category: str
    criterion: str
    max_score: float
    score: float
    status: str  # PASS, WARN, FAIL
    details: str
    findings: List[str] = field(default_factory=list)


def run_git(repo: Path, args: List[str]) -> str:
    try:
        res = subprocess.run(
            ["git", "-C", str(repo), *args],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
            timeout=15,
        )
        return res.stdout.strip() if res.returncode == 0 else ""
    except Exception:
        return ""


def parse_prisma_schema(schema_path: Path) -> Tuple[List[str], List[str], Dict[str, str]]:
    """Extract model names, enum names, and @@map table names from schema.prisma."""
    if not schema_path.exists():
        return [], [], {}
    text = schema_path.read_text(encoding="utf-8", errors="replace")
    models: List[str] = []
    enums: List[str] = []
    map_names: Dict[str, str] = {}

    model_pattern = re.compile(r"^\s*model\s+(\w+)\s*\{(.*?)^\s*\}", re.MULTILINE | re.DOTALL)
    for m in model_pattern.finditer(text):
        name, body = m.group(1), m.group(2)
        models.append(name)
        mm = re.search(r'@@map\("([^"]+)"\)', body)
        map_names[name] = mm.group(1) if mm else name

    enum_pattern = re.compile(r"^\s*enum\s+(\w+)\s*\{", re.MULTILINE)
    for m in enum_pattern.finditer(text):
        enums.append(m.group(1))

    return models, enums, map_names


def extract_docx_data(docx_path: Path):
    doc = docx.Document(str(docx_path))
    paragraphs = []
    headings = []
    blue_guidance = []
    template_markers = []
    broken_xrefs = []

    marker_re = re.compile(r"(<<[^>]+>>|\[TODO[^\]]*\]|\bTBD\b|\bFIXME\b|\bXXX\b)", re.IGNORECASE)
    xref_err_re = re.compile(r"Error!\s*Reference source not found\.?", re.IGNORECASE)

    for idx, p in enumerate(doc.paragraphs):
        txt = p.text.strip()
        style = p.style.name if p.style else ""
        paragraphs.append((idx, style, txt))

        if style.startswith("Heading") or style == "Title":
            headings.append((idx, style, txt))

        if txt:
            if marker_re.search(txt):
                template_markers.append((idx, txt[:120]))
            if xref_err_re.search(txt):
                broken_xrefs.append((idx, txt[:120]))

            # Check for blue guideline instructional text (common in SEP490 templates)
            for run in p.runs:
                if run.font and run.font.color and run.font.color.rgb:
                    rgb_str = str(run.font.color.rgb).upper()
                    # Typical template guidance blue: 0000FF, 0070C0, 2F5597, 4472C4
                    if rgb_str in {"0000FF", "0070C0", "2F5597", "4472C4", "0563C1"} and len(run.text.strip()) > 25:
                        if not run.text.strip().startswith("http"):
                            blue_guidance.append((idx, rgb_str, run.text.strip()[:100]))
                            break

    tables_text = []
    for ti, tbl in enumerate(doc.tables):
        rows_data = []
        for row in tbl.rows:
            rows_data.append([c.text.strip() for c in row.cells])
        tables_text.append((ti, rows_data))
        for ri, row_cells in enumerate(rows_data):
            joined = " | ".join(row_cells)
            if marker_re.search(joined):
                template_markers.append((f"Table {ti} R{ri}", joined[:120]))
            if xref_err_re.search(joined):
                broken_xrefs.append((f"Table {ti} R{ri}", joined[:120]))

    full_text = "\n".join(t for _, _, t in paragraphs if t)
    table_flat = "\n".join(" ".join(c for r in rows for c in r) for _, rows in tables_text)
    combined_text = full_text + "\n" + table_flat

    return {
        "doc": doc,
        "paragraphs": paragraphs,
        "headings": headings,
        "tables": tables_text,
        "full_text": full_text,
        "combined_text": combined_text,
        "blue_guidance": blue_guidance,
        "template_markers": template_markers,
        "broken_xrefs": broken_xrefs,
    }


def check_structure_and_order(headings: List[Tuple[int, str, str]], full_text: str) -> CheckResult:
    h1s = [t for _, s, t in headings if s == "Heading 1"]
    has_research = any(re.search(r"research\s+component", h, re.I) for h in h1s)
    if has_research:
        required_sections = [
            ("Abstract", r"\babstract\b"),
            ("Definitions & Acronyms", r"(definitions|acronyms|glossary)"),
            ("I. Introduction", r"^(I\.|1\.)\s*.*introduction"),
            ("II. Project Management Plan", r"^(II\.|2\.)\s*.*project\s+management"),
            ("III. Software Requirement Specification", r"^(III\.|3\.)\s*.*requirement"),
            ("IV. Research Component", r"^(IV\.|4\.)\s*.*research"),
            ("V. Software Design Document", r"^(V\.|5\.)\s*.*design"),
            ("VI. Software Testing Documentation", r"^(VI\.|6\.)\s*.*test"),
            ("VII. Release Package & User Guides", r"^(VII\.|7\.)\s*.*(release|user\s+guide)"),
            ("VIII. Conclusion", r"^(VIII\.|8\.)\s*.*conclusion"),
            ("References", r"\breferences\b"),
        ]
    else:
        required_sections = [
            ("Abstract", r"\babstract\b"),
            ("Definitions & Acronyms", r"(definitions|acronyms|glossary)"),
            ("I. Introduction", r"^(I\.|1\.)\s*.*introduction"),
            ("II. Project Management Plan", r"^(II\.|2\.)\s*.*project\s+management"),
            ("III. Software Requirement Specification", r"^(III\.|3\.)\s*.*requirement"),
            ("IV. Software Design Document", r"^(IV\.|4\.)\s*.*design"),
            ("V. Software Testing Documentation", r"^(V\.|5\.)\s*.*test"),
            ("VI. Release Package & User Guides", r"^(VI\.|6\.)\s*.*(release|user\s+guide)"),
            ("VII. Conclusion", r"^(VII\.|7\.)\s*.*conclusion"),
            ("References", r"\breferences\b"),
        ]

    found_positions = []
    missing = []
    for label, pat in required_sections:
        pos = None
        for i, h in enumerate(h1s):
            if re.search(pat, h, re.IGNORECASE):
                pos = i
                break
        if pos is None:
            # fallback check in all headings
            for _, _, h in headings:
                if re.search(pat, h, re.IGNORECASE):
                    pos = 999
                    break
        if pos is None:
            missing.append(label)
        else:
            found_positions.append((label, pos))

    # Check order among H1s
    h1_indices = [p for _, p in found_positions if p != 999]
    in_order = h1_indices == sorted(h1_indices)

    score = 10.0
    findings = []
    if missing:
        score -= min(6.0, len(missing) * 1.5)
        findings.append(f"Missing sections: {', '.join(missing)}")
    if not in_order:
        score -= 2.0
        findings.append("Heading 1 chapter order does not strictly match I -> II -> III -> IV -> V -> VI -> VII -> VIII -> References.")

    # Check VIII.1 - VIII.4 subsections
    all_h_text = "\n".join(h for _, _, h in headings)
    for sub_label, pat in [
        ("VIII.1 Achievements vs Objectives", r"achievements"),
        ("VIII.2 Limitations & Future Work", r"limitations"),
        ("VIII.3 AI Usage Statement", r"ai\s+usage"),
        ("VIII.4 Individual Contribution", r"individual\s+contribution"),
    ]:
        if not re.search(pat, all_h_text, re.IGNORECASE):
            score -= 0.75
            findings.append(f"Missing subsection: {sub_label}")

    score = max(0.0, round(score, 2))
    status = "PASS" if score >= 9.0 else ("WARN" if score >= 6.5 else "FAIL")
    return CheckResult(
        category="1. Guideline Structure & Format",
        criterion="Mandatory Report 7 sections & chapter order (Abstract, I–VIII, References)",
        max_score=10.0,
        score=score,
        status=status,
        details=f"Found {len(found_positions)}/{len(required_sections)} mandatory sections; H1 count={len(h1s)}; In order={in_order}",
        findings=findings,
    )


def check_abstract_quality(paragraphs: List[Tuple[int, str, str]]) -> CheckResult:
    abstract_lines = []
    in_abs = False
    for _, style, txt in paragraphs:
        if style.startswith("Heading") and re.search(r"\babstract\b", txt, re.IGNORECASE):
            in_abs = True
            continue
        if in_abs:
            if style.startswith("Heading") and not re.search(r"\babstract\b", txt, re.IGNORECASE):
                break
            if txt:
                abstract_lines.append(txt)

    abs_text = " ".join(abstract_lines)
    words = len(abs_text.split())
    has_citation = bool(re.search(r"\[\d+\]", abs_text))
    has_numbers = bool(re.search(r"\d+", abs_text))

    score = 5.0
    findings = []
    if not abs_text:
        score = 0.0
        findings.append("Abstract section is empty or not detected.")
    else:
        if words < 90 or words > 380:
            score -= 1.0
            findings.append(f"Abstract word count is {words} words (guideline: ~half page, typically 120–300 words).")
        if has_citation:
            score -= 1.5
            findings.append("Abstract contains citation markers like [1] (guideline forbids citations in Abstract).")
        if not has_numbers:
            score -= 1.5
            findings.append("Abstract lacks measurable numeric results (guideline requires quantifiable results).")

    status = "PASS" if score >= 4.5 else ("WARN" if score >= 3.0 else "FAIL")
    return CheckResult(
        category="1. Guideline Structure & Format",
        criterion="Abstract quality (4 elements, ~half page, no citations, has numbers)",
        max_score=5.0,
        score=max(0.0, score),
        status=status,
        details=f"Word count={words}, has_numbers={has_numbers}, has_citation={has_citation}",
        findings=findings,
    )


def check_template_cleanliness(data: dict) -> CheckResult:
    markers = data["template_markers"]
    xrefs = data["broken_xrefs"]
    blue = data["blue_guidance"]
    tables = data["tables"]

    # Check leftover "Record of Changes" tables in I-VII
    roc_tables = []
    for ti, rows in tables:
        if rows and any("record of changes" in " ".join(r).lower() or ("version" in " ".join(rows[0]).lower() and "author" in " ".join(rows[0]).lower() and "description" in " ".join(rows[0]).lower()) for r in rows[:2]):
            roc_tables.append(ti)

    score = 8.0
    findings = []
    if markers:
        score -= min(3.0, len(markers) * 0.5)
        findings.append(f"Found {len(markers)} template/placeholder markers (<<Sample>>/TODO/TBD): e.g. {markers[:3]}")
    if xrefs:
        score -= min(3.0, len(xrefs) * 1.0)
        findings.append(f"Found {len(xrefs)} broken Word cross-references ('Error! Reference source not found.'): e.g. {xrefs[:3]}")
    if blue:
        score -= min(2.0, len(blue) * 0.5)
        findings.append(f"Found {len(blue)} paragraphs with template-blue text (>25 chars): e.g. {blue[:2]}")
    if roc_tables:
        score -= min(2.0, len(roc_tables) * 0.5)
        findings.append(f"Found {len(roc_tables)} potential leftover 'Record of Changes' tables (indices: {roc_tables[:5]}). Guideline says remove individual report Record of Changes.")

    score = max(0.0, round(score, 2))
    status = "PASS" if score >= 7.0 else ("WARN" if score >= 5.0 else "FAIL")
    return CheckResult(
        category="1. Guideline Structure & Format",
        criterion="Template cleanliness (no <<Sample>>, no blue guide text, no broken xrefs, no leftover Record of Changes)",
        max_score=8.0,
        score=score,
        status=status,
        details=f"markers={len(markers)}, broken_xrefs={len(xrefs)}, blue_text={len(blue)}, leftover_RoC={len(roc_tables)}",
        findings=findings,
    )


def check_captions_and_numbering(paragraphs: List[Tuple[int, str, str]]) -> CheckResult:
    fig_nums = []
    tbl_nums = []
    fig_re = re.compile(r"^(?:Figure|Hình)\s+(\d+(?:\.\d+)?)\s*[:.\-]", re.IGNORECASE)
    tbl_re = re.compile(r"^(?:Table|Bảng)\s+(\d+(?:\.\d+)?)\s*[:.\-]", re.IGNORECASE)

    for _, style, txt in paragraphs:
        if style.startswith("toc"):
            continue
        mf = fig_re.match(txt)
        if mf:
            fig_nums.append(mf.group(1))
        mt = tbl_re.match(txt)
        if mt:
            tbl_nums.append(mt.group(1))

    fig_dups = [k for k, v in Counter(fig_nums).items() if v > 1]
    tbl_dups = [k for k, v in Counter(tbl_nums).items() if v > 1]

    score = 7.0
    findings = []
    if len(fig_nums) < 5:
        score -= 1.5
        findings.append(f"Very few Figure captions detected ({len(fig_nums)}). Check caption formatting.")
    if len(tbl_nums) < 5:
        score -= 1.5
        findings.append(f"Very few Table captions detected ({len(tbl_nums)}). Check caption formatting.")
    if fig_dups:
        score -= min(2.0, len(fig_dups) * 0.5)
        findings.append(f"Duplicate Figure numbers detected: {fig_dups[:10]}")
    if tbl_dups:
        score -= min(2.0, len(tbl_dups) * 0.5)
        findings.append(f"Duplicate Table numbers detected: {tbl_dups[:10]}")

    score = max(0.0, round(score, 2))
    status = "PASS" if score >= 6.0 else ("WARN" if score >= 4.0 else "FAIL")
    return CheckResult(
        category="1. Guideline Structure & Format",
        criterion="Figure & Table numbering continuity (no duplicates)",
        max_score=7.0,
        score=score,
        status=status,
        details=f"Figures={len(fig_nums)} (dups={len(fig_dups)}), Tables={len(tbl_nums)} (dups={len(tbl_dups)})",
        findings=findings,
    )


def check_cross_chapter_consistency(combined_text: str, tables: List[Tuple[int, List[List[str]]]]) -> CheckResult:
    # Extract identifiers
    id_patterns = {
        "OBJ": r"\bOBJ-\d+\b",
        "WF": r"\bWF-\d+\b",
        "BR": r"\bBR-\d+\b",
        "UC": r"\bUC-\d+\b",
        "FR": r"\bFR-\d+\b",
        "NFR": r"\bNFR-\d+\b",
        "UI": r"\bUI-\d+\b",
        "ADR": r"\bADR-\d+\b",
        "TC": r"\bTC-[A-Z0-9\-]+\b",
    }
    counts = {k: sorted(set(re.findall(pat, combined_text))) for k, pat in id_patterns.items()}

    # Check traceability matrix in tables
    has_traceability = False
    for _, rows in tables:
        if rows:
            header = " ".join(rows[0]).lower()
            if ("br" in header and "uc" in header and "fr" in header) or ("traceability" in header):
                has_traceability = True
                break

    score = 15.0
    findings = []
    missing_id_groups = [k for k, v in counts.items() if len(v) == 0]
    if missing_id_groups:
        score -= min(6.0, len(missing_id_groups) * 1.5)
        findings.append(f"Missing identifier series: {', '.join(missing_id_groups)}")
    if not has_traceability:
        score -= 4.0
        findings.append("Traceability matrix table (BR -> UC -> FR -> UI -> Class/Service -> Entity -> TC) not clearly detected.")

    # Check if OBJ-xx appears in both early chapters and VIII.1
    if len(counts["OBJ"]) > 0:
        # verify at least 2 occurrences per OBJ
        single_occ = [o for o in counts["OBJ"] if combined_text.count(o) < 2]
        if single_occ:
            score -= min(3.0, len(single_occ) * 0.5)
            findings.append(f"Objectives appearing only once (not cross-referenced in VIII.1): {single_occ}")

    score = max(0.0, round(score, 2))
    summary_counts = ", ".join(f"{k}={len(v)}" for k, v in counts.items())
    status = "PASS" if score >= 12.5 else ("WARN" if score >= 9.0 else "FAIL")
    return CheckResult(
        category="2. Cross-Chapter Consistency",
        criterion="Identifier series (OBJ, WF, BR, UC, FR, NFR, UI, ADR, TC) & Traceability Matrix",
        max_score=15.0,
        score=score,
        status=status,
        details=f"IDs: {summary_counts}; Traceability={has_traceability}",
        findings=findings,
    )


def check_pdf_sync(docx_path: Path, pdf_path: Optional[Path]) -> CheckResult:
    if not pdf_path or not pdf_path.exists():
        return CheckResult(
            category="2. Cross-Chapter Consistency",
            criterion="PDF & DOCX synchronization",
            max_score=10.0,
            score=5.0,
            status="WARN",
            details="PDF file not provided or not found.",
            findings=["Provide matching PDF to verify export parity."],
        )

    docx_mtime = docx_path.stat().st_mtime
    pdf_mtime = pdf_path.stat().st_mtime
    time_diff_hrs = (docx_mtime - pdf_mtime) / 3600.0

    pdf_pages = 0
    if pymupdf is not None:
        try:
            with pymupdf.open(str(pdf_path)) as pdf:
                pdf_pages = len(pdf)
        except Exception:
            pass

    score = 10.0
    findings = []
    if time_diff_hrs > 1.0:
        score -= 3.0
        findings.append(f"DOCX is newer than PDF by {time_diff_hrs:.1f} hours — re-export PDF before submission.")
    if pdf_pages < 50:
        score -= 2.0
        findings.append(f"PDF page count seems unusually low ({pdf_pages} pages).")

    status = "PASS" if score >= 9.0 else ("WARN" if score >= 6.0 else "FAIL")
    return CheckResult(
        category="2. Cross-Chapter Consistency",
        criterion="PDF & DOCX export parity & freshness",
        max_score=10.0,
        score=score,
        status=status,
        details=f"PDF pages={pdf_pages}, mtime_diff(docx-pdf)={time_diff_hrs:.2f}h",
        findings=findings,
    )


LEGACY_MODELS = {
    "SponsoredPlacement",
    "StoreFollow",
    "ProductReport",
    "MediaAsset",
    "CampaignParticipant",
    "CampaignProduct",
    "CouponProduct",
    "CouponCategory",
    "CustomerSavedCoupon",
    "StackedVoucherRedemption",
    "PlatformVoucherReimbursement",
    "StoreWallet",
    "ChatMessageReaction",
}

LEGACY_ENUMS = {
    "ShopOnboardingStatus",
    "ProductReportReason",
    "ProductReportStatus",
    "AssetType",
    "MediaAssetStatus",
    "CampaignParticipantStatus",
    "SponsoredPlacementStatus",
    "SponsoredPlacementFunding",
}


def check_database_truth(repo: Path, combined_text: str, include_legacy: bool = False) -> CheckResult:
    schema_path = repo / "backend" / "prisma" / "schema.prisma"
    all_models, all_enums, map_names = parse_prisma_schema(schema_path)

    if not all_models:
        return CheckResult(
            category="3. Codebase Ground Truth",
            criterion="Prisma Schema Tables & Enums vs Report SDD",
            max_score=15.0,
            score=0.0,
            status="FAIL",
            details="Could not parse backend/prisma/schema.prisma",
            findings=["backend/prisma/schema.prisma not found or empty."],
        )

    models = all_models if include_legacy else [m for m in all_models if m not in LEGACY_MODELS]
    enums = all_enums if include_legacy else [e for e in all_enums if e not in LEGACY_ENUMS]

    missing_models = []
    for m in models:
        mapped = map_names.get(m, m)
        if not re.search(rf"\b{re.escape(m)}\b", combined_text) and not re.search(rf"\b{re.escape(mapped)}\b", combined_text):
            missing_models.append(f"{m} ({mapped})")

    missing_enums = [e for e in enums if not re.search(rf"\b{re.escape(e)}\b", combined_text)]

    # Check claimed active counts in doc (must explicitly say Active so total-schema notes like "40 enumerations in total" don't false-trigger)
    claimed_tables = sorted(set(int(x) for x in re.findall(r"(\d+)\s+Active\s+(?:SQL\s+)?Tables", combined_text, re.IGNORECASE)))
    claimed_enums = sorted(set(int(x) for x in re.findall(r"(\d+)\s+Active\s+(?:Enums|enumerations)", combined_text, re.IGNORECASE)))

    score = 15.0
    findings = []
    if missing_models:
        penalty = min(7.0, len(missing_models) * 0.5)
        score -= penalty
        findings.append(f"{len(missing_models)}/{len(models)} active Prisma models not found in report text: {missing_models[:12]}")
    if missing_enums:
        penalty = min(4.0, len(missing_enums) * 0.5)
        score -= penalty
        findings.append(f"{len(missing_enums)}/{len(enums)} active Prisma enums not found in report text: {missing_enums[:12]}")

    if claimed_tables and (len(claimed_tables) > 1 or claimed_tables[0] != len(models)):
        score -= 1.0
        findings.append(f"Report mentions table counts {claimed_tables} (active schema models={len(models)}, total schema models={len(all_models)}). Ensure headings and prose match.")
    if claimed_enums and (len(claimed_enums) > 1 or claimed_enums[0] != len(enums)):
        score -= 1.0
        findings.append(f"Report mentions enum counts {claimed_enums} (active schema enums={len(enums)}, total schema enums={len(all_enums)}).")

    score = max(0.0, round(score, 2))
    status = "PASS" if score >= 13.0 else ("WARN" if score >= 9.0 else "FAIL")
    return CheckResult(
        category="3. Codebase Ground Truth",
        criterion="Database Schema parity (Active Prisma models & enums vs SDD Data Dictionary)",
        max_score=15.0,
        score=score,
        status=status,
        details=f"Active scope: {len(models)} models (ignored {len(all_models)-len(models)} legacy), {len(enums)} enums (ignored {len(all_enums)-len(enums)} legacy). Missing in doc: {len(missing_models)} models, {len(missing_enums)} enums.",
        findings=findings,
    )


def check_tech_and_modules_truth(repo: Path, combined_text: str) -> CheckResult:
    # Check backend controllers/modules & frontend pages
    backend_src = repo / "backend" / "src"
    frontend_pages = repo / "frontend" / "src" / "pages"
    mobile_dir = repo / "Mobile"

    be_files = list(backend_src.rglob("*.ts")) if backend_src.exists() else []
    fe_files = list(frontend_pages.rglob("*.tsx")) if frontend_pages.exists() else []
    mob_files = list(mobile_dir.rglob("*.tsx")) if mobile_dir.exists() else []

    # Check 5 user roles in schema / code vs doc
    roles = ["CUSTOMER", "COLLABORATOR", "SHOP_MANAGER", "SYSTEM_MANAGER", "SYSTEM_ADMIN"]
    missing_roles = [r for r in roles if r not in combined_text]

    # Check latest git commit hash mentioned in doc
    head_hash = run_git(repo, ["rev-parse", "--short=8", "HEAD"])
    has_head = bool(head_hash and head_hash in combined_text)

    # Check 4 team members
    team = ["Nguyễn Thành Thắng", "Nguyễn Đình Tuấn", "Nguyễn Phú Quý", "Phan Xuân Thịnh"]
    missing_team = [m for m in team if m not in combined_text]

    score = 15.0
    findings = []
    if missing_roles:
        score -= len(missing_roles) * 1.5
        findings.append(f"Missing standard UserRole(s) in report: {missing_roles}")
    if missing_team:
        score -= len(missing_team) * 1.5
        findings.append(f"Missing team member(s): {missing_team}")
    if head_hash and not has_head:
        score -= 1.0
        findings.append(f"Current git HEAD ({head_hash}) not referenced in report (check VI.6 / VIII.4).")

    score = max(0.0, round(score, 2))
    status = "PASS" if score >= 13.0 else ("WARN" if score >= 9.0 else "FAIL")
    return CheckResult(
        category="3. Codebase Ground Truth",
        criterion="Codebase stack, 5 roles, team ownership & Git HEAD sync",
        max_score=15.0,
        score=score,
        status=status,
        details=f"BE TS files={len(be_files)}, FE pages={len(fe_files)}, Mobile TSX={len(mob_files)}, Git HEAD={head_hash} (in doc={has_head})",
        findings=findings,
    )


def check_scanms_governance_rules(combined_text: str) -> CheckResult:
    """Verify Post-Review 2 immutable SCANMS rules (eliminated features, 2-stage formula, 4 WFs)."""
    forbidden_checks = [
        ("Media Hub", r"\bmedia\s+hub\b"),
        ("Voucher sàn / Platform Voucher", r"(voucher\s+sàn|platform\s+voucher|public\s+shop\s+voucher)"),
        ("Self-register Shop Manager", r"(đăng\s+ký\s+mở\s+shop|register\s+as\s+shop\s+manager|upgrade\s+to\s+shop\s+manager)"),
    ]

    leaked = []
    for label, pat in forbidden_checks:
        matches = re.findall(pat, combined_text, re.IGNORECASE)
        if matches:
            # Check if it's only mentioned in "Exclusions / Eliminated" context
            leaked.append(f"{label} ({len(matches)} hits)")

    # Verify key financial & workflow invariants appear
    invariants = [
        ("4 Core Workflows (WF-01..WF-04)", all(f"WF-0{i}" in combined_text for i in range(1, 5))),
        ("Floor Price (floorPrice / minimum price)", bool(re.search(r"(floorPrice|floor\s+price|minimum\s+approved\s+price|giá\s+sàn)", combined_text, re.IGNORECASE))),
        ("16% / 25% Deal Escalation Cap", ("16%" in combined_text and "25%" in combined_text)),
        ("14-day Return/SLA Window", bool(re.search(r"14[\s\-]day", combined_text, re.IGNORECASE))),
        ("10% PIT (Thuế TNCN)", bool(re.search(r"10%\s*PIT", combined_text, re.IGNORECASE))),
    ]
    missing_inv = [name for name, ok in invariants if not ok]

    score = 15.0
    findings = []
    if leaked:
        score -= min(6.0, len(leaked) * 2.0)
        findings.append(f"Potential references to eliminated features (verify if only in Exclusions): {leaked}")
    if missing_inv:
        score -= min(6.0, len(missing_inv) * 2.0)
        findings.append(f"Missing SCANMS core invariants: {missing_inv}")

    score = max(0.0, round(score, 2))
    status = "PASS" if score >= 13.0 else ("WARN" if score >= 9.0 else "FAIL")
    return CheckResult(
        category="3. Codebase Ground Truth",
        criterion="SCANMS Post-Review 2 Governance (no eliminated features, 4 WFs, 2-stage 10%+Tier / <=16% / <=25%, 10% PIT)",
        max_score=15.0,
        score=score,
        status=status,
        details=f"Invariants OK={len(invariants)-len(missing_inv)}/{len(invariants)}; Eliminated-term hits={len(leaked)}",
        findings=findings,
    )


def render_markdown_report(
    docx_path: Path,
    pdf_path: Optional[Path],
    results: List[CheckResult],
) -> str:
    total_score = sum(r.score for r in results)
    max_total = sum(r.max_score for r in results)
    pct = (total_score / max_total * 100.0) if max_total else 0.0

    grade = "A (Excellent)" if pct >= 90 else ("B+ (Good)" if pct >= 80 else ("B (Acceptable)" if pct >= 70 else ("C (Needs Revision)" if pct >= 60 else "F (Major Gaps)")))

    lines = [
        "# SEP490 Report 7 — Automated Grade & Codebase Verification Report",
        "",
        f"- **Target DOCX:** `{docx_path}`",
        f"- **Target PDF:** `{pdf_path}`" if pdf_path else "- **Target PDF:** N/A",
        f"- **Evaluated At:** {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",
        f"- **Total Score:** **{total_score:.2f} / {max_total:.2f}** ({pct:.1f}%) — **{grade}**",
        "",
        "## Score Breakdown",
        "",
        "| Category | Criterion | Score | Max | Status | Summary |",
        "| :--- | :--- | :---: | :---: | :---: | :--- |",
    ]
    for r in results:
        lines.append(f"| {r.category} | {r.criterion} | **{r.score:.2f}** | {r.max_score:.0f} | `{r.status}` | {r.details} |")

    lines.extend(["", "## Detailed Findings & Action Items", ""])
    any_finding = False
    for r in results:
        if r.findings:
            any_finding = True
            lines.append(f"### [{r.status}] {r.criterion}")
            for f in r.findings:
                lines.append(f"- {f}")
            lines.append("")
    if not any_finding:
        lines.append("- No critical discrepancies detected across automated checks.")

    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description="Grade SEP490 Report 7 DOCX/PDF against Guideline & Codebase.")
    parser.add_argument("--docx", required=True, help="Path to Report 7 .docx")
    parser.add_argument("--pdf", default="", help="Path to Report 7 .pdf (optional)")
    parser.add_argument("--repo", default=".", help="Path to workspace repo root")
    parser.add_argument("--out", default="", help="Optional output markdown report path")
    parser.add_argument("--include-legacy", action="store_true", help="Include 13 legacy/deprecated Prisma models & 8 enums")
    args = parser.parse_args()

    docx_path = Path(args.docx).resolve()
    pdf_path = Path(args.pdf).resolve() if args.pdf else None
    repo_path = Path(args.repo).resolve()

    if not docx_path.exists():
        print(f"ERROR: DOCX not found: {docx_path}", file=sys.stderr)
        sys.exit(1)

    data = extract_docx_data(docx_path)

    results = [
        check_structure_and_order(data["headings"], data["full_text"]),
        check_abstract_quality(data["paragraphs"]),
        check_template_cleanliness(data),
        check_captions_and_numbering(data["paragraphs"]),
        check_cross_chapter_consistency(data["combined_text"], data["tables"]),
        check_pdf_sync(docx_path, pdf_path),
        check_database_truth(repo_path, data["combined_text"], include_legacy=args.include_legacy),
        check_tech_and_modules_truth(repo_path, data["combined_text"]),
        check_scanms_governance_rules(data["combined_text"]),
    ]

    report_md = render_markdown_report(docx_path, pdf_path, results)
    if args.out:
        out_path = Path(args.out).resolve()
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(report_md, encoding="utf-8")
        print(f"Saved report to {out_path}")
    print(report_md)


if __name__ == "__main__":
    main()
