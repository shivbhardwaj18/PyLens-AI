import io
from typing import Any, Dict
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    HRFlowable,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

NAVY = colors.HexColor("#0f172a")
INDIGO = colors.HexColor("#4338ca")
SLATE_TEXT = colors.HexColor("#334155")
MUTED = colors.HexColor("#64748b")
BORDER = colors.HexColor("#cbd5e1")
SURFACE = colors.HexColor("#f8fafc")

SEVERITY_COLORS = {
    "LOW": colors.HexColor("#2563eb"),
    "MEDIUM": colors.HexColor("#d97706"),
    "HIGH": colors.HexColor("#dc2626"),
    "CRITICAL": colors.HexColor("#991b1b"),
}


def _safe(value: Any) -> str:
    return escape(str(value if value is not None else "—"))


def generate_pdf_report(analysis: Dict[str, Any]) -> bytes:
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=letter,
        leftMargin=0.65 * inch,
        rightMargin=0.65 * inch,
        topMargin=0.6 * inch,
        bottomMargin=0.6 * inch,
        title="PyLens AI — Code Quality & Risk Report",
    )
    styles = getSampleStyleSheet()

    brand_style = ParagraphStyle(
        "BrandTitle",
        parent=styles["Title"],
        fontSize=19,
        leading=24,
        textColor=colors.white,
        alignment=0,
    )
    subtitle_style = ParagraphStyle(
        "BrandSub",
        parent=styles["Normal"],
        fontSize=9.5,
        textColor=colors.HexColor("#c7d2fe"),
    )
    h2 = ParagraphStyle(
        "SectionHeading",
        parent=styles["Heading2"],
        fontSize=12.5,
        leading=16,
        textColor=NAVY,
        spaceBefore=14,
        spaceAfter=6,
    )
    normal = ParagraphStyle(
        "BodyTextCustom",
        parent=styles["Normal"],
        fontSize=9.5,
        leading=13.5,
        textColor=SLATE_TEXT,
    )
    meta_style = ParagraphStyle(
        "MetaText",
        parent=normal,
        fontSize=9,
        textColor=MUTED,
    )

    story = []

    # Header Banner
    banner_table = Table(
        [
            [
                Paragraph("<b>PyLens AI</b> — Code Quality &amp; Defect Risk Report", brand_style),
            ],
            [
                Paragraph("Intelligent Python Code Quality &amp; Risk Analyzer", subtitle_style),
            ],
        ],
        colWidths=[7.2 * inch],
    )
    banner_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), NAVY),
                ("LEFTPADDING", (0, 0), (-1, -1), 14),
                ("RIGHTPADDING", (0, 0), (-1, -1), 14),
                ("TOPPADDING", (0, 0), (0, 0), 12),
                ("BOTTOMPADDING", (0, 0), (0, 0), 2),
                ("TOPPADDING", (0, 1), (0, 1), 0),
                ("BOTTOMPADDING", (0, 1), (0, 1), 12),
            ]
        )
    )
    story.append(banner_table)
    story.append(Spacer(1, 10))

    # Metadata block
    meta_table = Table(
        [
            [
                Paragraph(f"<b>File:</b> {_safe(analysis.get('filename'))}", meta_style),
                Paragraph(f"<b>Language:</b> {_safe(analysis.get('language', 'python')).title()}", meta_style),
            ],
            [
                Paragraph(f"<b>Timestamp:</b> {_safe(analysis.get('created_at'))}", meta_style),
                Paragraph(f"<b>Analysis ID:</b> {_safe(analysis.get('id'))}", meta_style),
            ],
        ],
        colWidths=[3.6 * inch, 3.6 * inch],
    )
    meta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), SURFACE),
                ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    story.append(meta_table)
    story.append(Spacer(1, 8))

    # Overall Summary
    story.append(Paragraph("Executive Summary", h2))
    risk_level = str(analysis.get("risk_level") or "LOW")
    risk_color = SEVERITY_COLORS.get(risk_level, INDIGO)
    result_table = Table(
        [
            ["Overall Code Quality Score", f"{_safe(analysis.get('quality_score'))} / 100"],
            [
                "Predicted Defect Risk",
                f"{_safe(risk_level)} ({_safe(analysis.get('risk_score'))} / 100)",
            ],
        ],
        colWidths=[3.6 * inch, 3.6 * inch],
    )
    result_table.setStyle(
        TableStyle(
            [
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
                ("BACKGROUND", (0, 0), (0, -1), SURFACE),
                ("TEXTCOLOR", (0, 0), (-1, -1), NAVY),
                ("TEXTCOLOR", (1, 1), (1, 1), risk_color),
                ("FONTNAME", (1, 0), (1, 1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 10),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    story.append(result_table)

    # Quality Sub-Scores
    sub_scores = analysis.get("sub_scores") or {}
    if sub_scores:
        story.append(Paragraph("Quality Sub-Scores", h2))
        rows = [["Quality Dimension", "Score (0-100)"]] + [
            [k.replace("_", " ").title(), f"{v} / 100"] for k, v in sub_scores.items()
        ]
        t = Table(rows, colWidths=[3.6 * inch, 3.6 * inch])
        t.setStyle(
            TableStyle(
                [
                    ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
                    ("BACKGROUND", (0, 0), (-1, 0), INDIGO),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SURFACE]),
                    ("FONTSIZE", (0, 0), (-1, -1), 9.5),
                    ("LEFTPADDING", (0, 0), (-1, -1), 10),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.append(t)

    # Code Metrics
    metrics = analysis.get("metrics") or {}
    if metrics:
        story.append(Paragraph("Code Metrics", h2))
        metric_rows = [
            ["Lines of Code (LOC)", metrics.get("loc")],
            ["Functions", metrics.get("function_count")],
            ["Classes", metrics.get("class_count")],
            ["Average Cyclomatic Complexity", metrics.get("avg_complexity")],
            ["Maximum Cyclomatic Complexity", metrics.get("max_complexity")],
            ["Average Function Length", metrics.get("avg_function_length")],
            ["Maximum Function Length", metrics.get("max_function_length")],
            ["Maximum Nesting Depth", metrics.get("max_nesting_depth")],
            ["Maintainability Index", metrics.get("maintainability_index")],
        ]
        t = Table(
            [["Metric", "Measured Value"]] + [[str(a), str(b)] for a, b in metric_rows],
            colWidths=[3.6 * inch, 3.6 * inch],
        )
        t.setStyle(
            TableStyle(
                [
                    ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
                    ("BACKGROUND", (0, 0), (-1, 0), NAVY),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, SURFACE]),
                    ("FONTSIZE", (0, 0), (-1, -1), 9),
                    ("LEFTPADDING", (0, 0), (-1, -1), 10),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        story.append(t)

    # AI Explanation
    explanation = analysis.get("ai_explanation")
    if explanation:
        story.append(Paragraph("AI Review Explanation", h2))
        ai_box = Table([[Paragraph(_safe(explanation), normal)]], colWidths=[7.2 * inch])
        ai_box.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#eef2ff")),
                    ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#c7d2fe")),
                    ("LEFTPADDING", (0, 0), (-1, -1), 10),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                    ("TOPPADDING", (0, 0), (-1, -1), 8),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                ]
            )
        )
        story.append(ai_box)

    # Code Smells
    findings = analysis.get("findings") or []
    story.append(Paragraph(f"Code Smells ({len(findings)})", h2))
    if findings:
        for f in findings:
            line_str = f"Line {f['line']}" if f.get("line") else "Line: N/A"
            story.append(
                Paragraph(
                    f"<b>[{_safe(f['severity'])}] {_safe(f['title'])}</b> ({_safe(line_str)}) — {_safe(f['description'])}",
                    normal,
                )
            )
            story.append(Spacer(1, 4))
    else:
        story.append(Paragraph("No code smells were detected.", meta_style))

    # Security Findings
    sec = analysis.get("security_findings") or []
    story.append(Paragraph(f"Security Findings ({len(sec)})", h2))
    if sec:
        for f in sec:
            line_str = f"Line {f['line']}" if f.get("line") else "Line: N/A"
            story.append(
                Paragraph(
                    f"<b>[{_safe(f['severity'])}] {_safe(f['issue'])}</b> ({_safe(line_str)}) — {_safe(f['explanation'])}",
                    normal,
                )
            )
            story.append(Spacer(1, 4))
    else:
        story.append(Paragraph("No high-confidence security pattern issues detected.", meta_style))

    # Recommendations
    recs = analysis.get("recommendations") or []
    if recs:
        story.append(Paragraph("Prioritized Recommendations", h2))
        for r in recs:
            story.append(
                Paragraph(
                    f"<b>{_safe(r['rank'])}. {_safe(r['priority_label'])}</b> — {_safe(r['recommendation'])}",
                    normal,
                )
            )
            story.append(Spacer(1, 4))

    story.append(Spacer(1, 14))
    story.append(HRFlowable(width="100%", thickness=0.5, color=BORDER))
    story.append(Spacer(1, 6))
    story.append(
        Paragraph(
            "PyLens AI Disclaimer: Defect Risk is a model-based estimate derived from measurable code-quality "
            "signals, not a guarantee of future bugs. Security findings reflect static pattern analysis only "
            "and do not replace a comprehensive security audit.",
            ParagraphStyle("Disclaimer", parent=normal, fontSize=8, textColor=MUTED),
        )
    )

    doc.build(story)
    buffer.seek(0)
    return buffer.read()
