"""Generate the three figures used in the ShramSetu manuscript.

Run from the paper/ directory:
    python make_figures.py

The figures are deliberately simple vector-like PNGs so that they remain
legible in Word and PDF and can be edited later.
"""

from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch, Polygon
import matplotlib.patheffects as pe

OUT = Path(__file__).resolve().parent / "figures"
OUT.mkdir(parents=True, exist_ok=True)

NAVY = "#0F2A43"
ORANGE = "#F2762E"
GREEN = "#147D64"
MUTED = "#5C6B78"
LIGHT = "#F7F4EF"
PALE_BLUE = "#E8F0FE"
PALE_ORANGE = "#FEF1E8"
PALE_GREEN = "#E6F3EF"
WHITE = "#FFFFFF"

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 10,
    "axes.edgecolor": MUTED,
    "axes.labelcolor": NAVY,
    "text.color": NAVY,
})


def box(ax, x, y, w, h, title, body="", fc=WHITE, ec=NAVY, title_size=10, body_size=8.5):
    patch = FancyBboxPatch(
        (x, y), w, h,
        boxstyle="round,pad=0.008,rounding_size=0.012",
        linewidth=1.2, edgecolor=ec, facecolor=fc, zorder=2,
    )
    ax.add_patch(patch)
    if body:
        ax.text(x + w / 2, y + h * 0.66, title, ha="center", va="center",
                fontsize=title_size, fontweight="bold", color=NAVY, zorder=3)
        ax.text(x + w / 2, y + h * 0.30, body, ha="center", va="center",
                fontsize=body_size, color=MUTED, zorder=3, linespacing=1.25)
    else:
        ax.text(x + w / 2, y + h / 2, title, ha="center", va="center",
                fontsize=title_size, fontweight="bold", color=NAVY, zorder=3,
                linespacing=1.25)


def arrow(ax, xy_from, xy_to, label="", color=NAVY, style="-|>", rad=0.0,
          lw=1.2, label_offset=(0, 0), fontsize=8):
    ax.add_patch(FancyArrowPatch(
        xy_from, xy_to, arrowstyle=style, mutation_scale=12,
        linewidth=lw, color=color, connectionstyle=f"arc3,rad={rad}",
        shrinkA=2, shrinkB=2, zorder=1,
    ))
    if label:
        mx = (xy_from[0] + xy_to[0]) / 2 + label_offset[0]
        my = (xy_from[1] + xy_to[1]) / 2 + label_offset[1]
        ax.text(mx, my, label, ha="center", va="center", fontsize=fontsize,
                color=MUTED, bbox=dict(boxstyle="round,pad=0.18", fc=WHITE,
                                       ec="none", alpha=0.92), zorder=4)


def fig1():
    fig, ax = plt.subplots(figsize=(10.5, 5.6))
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")

    box(ax, 0.03, 0.55, 0.26, 0.31,
        "Browser",
        "React 18 + TypeScript PWA\n6 languages · voice · offline drafts",
        fc=PALE_BLUE, ec="#4285F4")
    box(ax, 0.39, 0.55, 0.25, 0.31,
        "Express API  :8000",
        "JWT · rate limits · scope · audit\ngrievances · wages · documents",
        fc=PALE_ORANGE, ec=ORANGE)
    box(ax, 0.72, 0.62, 0.25, 0.22,
        "MongoDB",
        "users · grievances · documents\nwages · notifications · audit",
        fc="#EEF3F8", ec=MUTED)
    box(ax, 0.39, 0.12, 0.25, 0.28,
        "FastAPI AI  :8100",
        "RAG · FAISS · similarity gate\nSTT · TTS · PII stripping",
        fc=PALE_GREEN, ec=GREEN)
    box(ax, 0.72, 0.14, 0.25, 0.22,
        "External providers",
        "Groq LLM · translation\n(no worker PII)",
        fc="#F3F0F8", ec="#6B5B95")

    arrow(ax, (0.29, 0.705), (0.39, 0.705), "REST + JWT", label_offset=(0, 0.035))
    arrow(ax, (0.64, 0.705), (0.72, 0.705), "Mongoose", label_offset=(0, 0.035))
    arrow(ax, (0.515, 0.55), (0.515, 0.40), "X-Internal-Key", label_offset=(0.12, 0))
    arrow(ax, (0.64, 0.26), (0.72, 0.25), "after PII strip", label_offset=(0, 0.035))

    ax.text(0.03, 0.95, "ShramSetu: three services, one boundary",
            fontsize=13, fontweight="bold", color=NAVY)
    ax.text(0.03, 0.90, "The browser never calls the AI service; only the API server does, with an internal key.",
            fontsize=9, color=MUTED)

    fig.tight_layout()
    fig.savefig(OUT / "fig1_architecture.png", dpi=300, bbox_inches="tight",
                facecolor="white")
    plt.close(fig)


def fig2():
    fig, ax = plt.subplots(figsize=(8.4, 10.2))
    ax.set_xlim(0, 1)
    ax.set_ylim(0, 1)
    ax.axis("off")

    def proc(y, text, fc=WHITE, ec=NAVY, h=0.055, x=0.25, w=0.5, fs=9.5):
        box(ax, x, y, w, h, text, fc=fc, ec=ec, title_size=fs)

    def decision(y, text, h=0.075, x=0.30, w=0.40, fs=9):
        pts = [(x + w / 2, y + h), (x + w, y + h / 2), (x + w / 2, y), (x, y + h / 2)]
        ax.add_patch(Polygon(pts, closed=True, facecolor=PALE_ORANGE,
                             edgecolor=ORANGE, linewidth=1.2, zorder=2))
        ax.text(x + w / 2, y + h / 2, text, ha="center", va="center",
                fontsize=fs, color=NAVY, zorder=3, linespacing=1.2)

    ax.text(0.5, 0.975, "Verification-gated RAG pipeline", ha="center",
            fontsize=13, fontweight="bold", color=NAVY)
    ax.text(0.5, 0.945, "A refusal can happen before or after generation; neither path guesses.",
            ha="center", fontsize=8.5, color=MUTED)

    proc(0.855, "Worker question\n(any of six languages)")
    proc(0.755, "Translate to English\n(cached on disk)", fc="#F7FAFF")
    proc(0.655, "FAISS dense search\ntop 24 candidates", fc="#F7FAFF")
    decision(0.545, "Top similarity\n≥ 0.45?")
    proc(0.455, "Hybrid rerank\nBM25(translation) + BM25(original)\nRRF · weight 0.3", fc="#F7FAFF")
    proc(0.355, "Top 3 deduplicated chunks\n+ source metadata")
    proc(0.255, "LLM answers in the worker's language\nonly from retrieved context", fc="#F7FAFF")
    decision(0.145, "Grounded in\nthe context?")
    proc(0.050, "Answer + citations + confidence\n+ 'not legal advice' disclaimer",
         fc=PALE_GREEN, ec=GREEN)

    # refusal boxes
    box(ax, 0.78, 0.545, 0.18, 0.075, "Refuse",
        "no context sent\nto the LLM", fc="#FDECEA", ec="#C0392B", title_size=10, body_size=7.5)
    box(ax, 0.78, 0.145, 0.18, 0.075, "Refuse",
        "no unsupported\nanswer", fc="#FDECEA", ec="#C0392B", title_size=10, body_size=7.5)

    arrow(ax, (0.5, 0.855), (0.5, 0.810), "")
    arrow(ax, (0.5, 0.755), (0.5, 0.710), "")
    arrow(ax, (0.5, 0.655), (0.5, 0.620), "")
    arrow(ax, (0.5, 0.545), (0.5, 0.510), "yes", label_offset=(0.025, 0.0))
    arrow(ax, (0.5, 0.455), (0.5, 0.410), "")
    arrow(ax, (0.5, 0.355), (0.5, 0.310), "")
    arrow(ax, (0.5, 0.255), (0.5, 0.220), "")
    arrow(ax, (0.5, 0.145), (0.5, 0.105), "yes", label_offset=(0.025, 0.0))
    arrow(ax, (0.70, 0.582), (0.78, 0.582), "no", label_offset=(0.0, 0.018), color="#C0392B")
    arrow(ax, (0.70, 0.182), (0.78, 0.182), "no", label_offset=(0.0, 0.018), color="#C0392B")

    ax.text(0.25, 0.015,
            "The 0.45 gate is the first refusal layer; the grounded flag is the second.",
            fontsize=8.5, color=MUTED, style="italic")

    fig.tight_layout()
    fig.savefig(OUT / "fig2_rag_pipeline.png", dpi=300, bbox_inches="tight",
                facecolor="white")
    plt.close(fig)


def fig3():
    languages = ["Bengali", "English", "Hindi", "Malayalam", "Tamil", "Telugu"]
    hit1 = [83, 94, 88, 100, 83, 100]
    hit3 = [83, 100, 100, 100, 83, 100]
    n = [6, 18, 8, 5, 6, 6]

    fig, ax = plt.subplots(figsize=(8.6, 4.6))
    x = range(len(languages))
    width = 0.36
    bars1 = ax.bar([i - width / 2 for i in x], hit1, width,
                   label="hit@1", color=NAVY, edgecolor="white")
    bars2 = ax.bar([i + width / 2 for i in x], hit3, width,
                   label="hit@3", color=ORANGE, edgecolor="white")

    for bars in (bars1, bars2):
        for b in bars:
            ax.text(b.get_x() + b.get_width() / 2, b.get_height() + 1.5,
                    f"{int(b.get_height())}%", ha="center", va="bottom",
                    fontsize=8.5, color=NAVY)

    ax.set_ylim(0, 112)
    ax.set_ylabel("Retrieval accuracy (%)")
    ax.set_xticks(list(x))
    ax.set_xticklabels([f"{l}\n(n={k})" for l, k in zip(languages, n)], fontsize=9)
    ax.axhline(92, color=MUTED, linestyle=":", linewidth=1)
    ax.legend(loc="upper center", bbox_to_anchor=(0.5, 1.16), frameon=False, ncol=2)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.grid(axis="y", color="#E6E6E6", linewidth=0.8)
    ax.set_axisbelow(True)

    fig.tight_layout()
    fig.savefig(OUT / "fig3_results.png", dpi=300, bbox_inches="tight",
                facecolor="white")
    plt.close(fig)


if __name__ == "__main__":
    fig1()
    fig2()
    fig3()
    print("Wrote figures to", OUT)
