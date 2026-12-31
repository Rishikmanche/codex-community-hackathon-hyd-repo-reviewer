"""Build print figures from the held-out result files. Requires matplotlib."""
import json
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.ticker import PercentFormatter

ROOT = Path(__file__).resolve().parent
BASE = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "results"
OUT = BASE / "figures"
OUT.mkdir(parents=True, exist_ok=True)
INK, MUTED, GRID = "#162D43", "#51667A", "#D9E2E7"
COLORS = ["#738294", "#5377AC", "#B1542C", "#00766A"]
METHODS = ["rules", "single", "fixed", "adaptive"]
LABELS = ["Rules", "Single", "Fixed", "Adaptive"]
plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 10, "text.color": INK,
                     "axes.labelcolor": INK, "xtick.color": MUTED, "ytick.color": MUTED})


def panel(ax, title, labels):
    ax.set_title(title, loc="left", fontweight="bold", fontsize=12, pad=12)
    ax.spines[:].set_visible(False)
    ax.tick_params(length=0, pad=7)
    ax.set_yticks(range(len(labels)), labels)
    ax.invert_yaxis()
    ax.grid(axis="x", color=GRID, linewidth=.75)
    ax.set_axisbelow(True)


def chart(corpus, name):
    data = json.loads((BASE / corpus / "results.json").read_text())
    summary = data["summary"]
    paired = json.loads((BASE / corpus / "paired.json").read_text())["comparisons"]
    fig, axes = plt.subplots(2, 2, figsize=(11.6, 7.35))
    fig.subplots_adjust(left=.17, right=.95, top=.82, bottom=.14, hspace=.64, wspace=.52)
    fig.text(.055, .93, name, fontsize=19, fontweight="bold")
    fig.text(.055, .88, "Qwen2.5-Coder 1.5B Instruct   /   12 held-out changes   /   " +
             str(data["summary"]["rules"]["tp"] + data["summary"]["rules"]["fn"]) + " reference locations",
             color=MUTED, fontsize=11)
    for ax, metric, label in zip(axes[0], ["tokens", "f1"], ["Model tokens across all changes", "Changed-line F1"]):
        values = [summary[m][metric] for m in METHODS]
        panel(ax, label, LABELS)
        ax.barh(range(4), values, height=.57, color=COLORS)
        maximum = max(values) or 1
        ax.set_xlim(0, maximum * 1.28)
        if metric == "f1":
            ax.xaxis.set_major_formatter(PercentFormatter(1))
        else:
            ax.xaxis.set_major_formatter(lambda x, _: f"{x/1000:g}k" if x else "0")
        for i, value in enumerate(values):
            text = f"{value:,}" if metric == "tokens" else f"{value:.1%}"
            ax.text(value + maximum * .025, i, text, va="center", fontsize=10, weight="bold")
    controls = ["single", "fixed", "no-routing", "no-context", "no-verification"]
    labels = ["Single", "Fixed", "No routing", "No context filter", "No verification"]
    for ax, metric, title in zip(axes[1], ["savings", "f1Delta"], ["Adaptive token savings vs. control", "Adaptive F1 change vs. control (pp)"]):
        panel(ax, title, labels)
        factor = 100
        values = [paired[m][metric] * factor for m in controls]
        bounds = [paired[m]["sensitivity"][metric] if paired[m]["sensitivity"] else None for m in controls]
        limits = values + [v * factor for b in bounds if b for v in b]
        span = max(max(limits) - min(limits), 10)
        ax.set_xlim(min(0, min(limits)) - span * .27, max(0, max(limits)) + span * .27)
        ax.axvline(0, color=MUTED, lw=1)
        for i, (v, b) in enumerate(zip(values, bounds)):
            if b:
                ax.plot([x * factor for x in b], [i,i], color="#829AA8", lw=2.6, solid_capstyle="round")
            ax.scatter(v, i, s=50, color=COLORS[3], zorder=3, edgecolor="white", linewidth=.6)
            offset = span * .045
            ax.text(v + (offset if v >= 0 else -offset), i-.18, f"{v:+.1f}" if v else "0.0",
                    va="center", ha="left" if v >= 0 else "right", fontsize=9, weight="bold")
        if metric == "savings":
            ax.xaxis.set_major_formatter(PercentFormatter(100))
    note = ("Intervals show paired project bootstrap percentiles across six repositories. "
            "One context-control call was skipped under budget." if corpus == "aacr" else
            "Synthetic cases were authored for this study. No sampling intervals are estimated.")
    fig.text(.055, .065, note, fontsize=9.4, color=MUTED)
    fig.text(.055, .031, "F1 measures location agreement. Verification replay uses the same inference calls as adaptive review.",
             fontsize=9.4, color=MUTED)
    fig.savefig(OUT / (corpus + ".png"), dpi=220, facecolor="white")
    plt.close(fig)


if __name__ == "__main__":
    chart("aacr", "Real pull requests   /   AACR-Bench v2.1")
    chart("synthetic", "Synthetic patches   /   ReviewOpt fixtures")
