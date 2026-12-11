#!/usr/bin/env python3
"""Render the evaluation charts (paper Fig. 4-6) from paper/evaluation/*.json.

Output: paper/figs/{throughput,latency,index_ablation}.png

Same typography as the other figures (Tinos ~ Times), designed at 400 px/in
for the 3.52 in column width. Throughput and latency bars are the mean of the
three trials with +/-1 sample-standard-deviation whiskers; ablation bars are
the median across trials (matching Table IV) with min-max whiskers.
"""
import json
import os
import statistics

import matplotlib

matplotlib.use("Agg")
from matplotlib import font_manager
import matplotlib.pyplot as plt

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, "fonts")
FIGS = os.path.join(HERE, "figs")
EVAL = os.path.join(HERE, "evaluation")
os.makedirs(FIGS, exist_ok=True)

for fn in ("Tinos_400Regular.ttf", "Tinos_700Bold.ttf"):
    font_manager.fontManager.addfont(os.path.join(FONTS, fn))

plt.rcParams.update({
    "font.family": "Tinos",
    "font.size": 8,
    "axes.labelsize": 8,
    "xtick.labelsize": 8,
    "ytick.labelsize": 7,
    "legend.fontsize": 7.5,
    "axes.linewidth": 0.6,
    "figure.dpi": 400,
    "savefig.dpi": 400,
})

NAVY = "#18365e"    # matches make_figures.py palette
ORANGE = "#a05a14"
GRID = "#d7d7d7"


def load(name):
    with open(os.path.join(EVAL, name), encoding="utf-8") as fh:
        return json.load(fh)


def api_trials(doc, endpoint):
    """{connections: {"rps": [...], "lat": [...]}} in trial order."""
    out = {}
    for row in doc["api"]:
        if row["endpoint"] != endpoint:
            continue
        out.setdefault(row["connections"], {"rps": [], "lat": []})
        out[row["connections"]]["rps"].append(row["rps"])
        out[row["connections"]]["lat"].append(row["latency"]["average"])
    return out


def fmt(v, kind):
    if kind == "rps":
        return f"{v:,.0f}" if v >= 100 else f"{v:.1f}"
    if kind == "lat":
        return f"{v:.2f}"
    return f"{v:.1f}"  # ablation, ms to 1 dp like Table IV


def grouped_bars(groups, series, ylabel, kind, outfile):
    """series: [(label, color, [values per group], [err per group]), ...]"""
    import numpy as np

    x = np.arange(len(groups))
    n = len(series)
    width = 0.36 if n == 2 else 0.24
    fig, ax = plt.subplots(figsize=(3.52, 2.25))
    for i, (label, color, vals, errs) in enumerate(series):
        off = (i - (n - 1) / 2) * width
        bars = ax.bar(x + off, vals, width * 0.94, label=label,
                      color=color, edgecolor="black", linewidth=0.5,
                      yerr=errs, capsize=2.5,
                      error_kw=dict(elinewidth=0.7, capthick=0.7))
        for b, v, e in zip(bars, vals, errs):
            ax.annotate(fmt(v, kind), (b.get_x() + b.get_width() / 2, v + e),
                        textcoords="offset points", xytext=(0, 3),
                        ha="center", va="bottom", fontsize=6.5)
    ax.set_xticks(x, groups)
    ax.set_ylabel(ylabel)
    ax.set_xlabel("Concurrent connections")
    ax.grid(axis="y", color=GRID, linewidth=0.6)
    ax.set_axisbelow(True)
    ax.spines[["top", "right"]].set_visible(False)
    ax.legend(frameon=False, loc="upper left")
    fig.tight_layout(pad=0.4)
    path = os.path.join(FIGS, outfile)
    fig.savefig(path, bbox_inches="tight")
    plt.close(fig)
    print("saved", path)


def main():
    # ---- Fig. 4 / Fig. 5: cache ablation (Table III data) -----------------
    on = api_trials(load("results.json"), "nearby")
    off = api_trials(load("results-uncached.json"), "nearby")
    conns = sorted(on)
    assert conns == sorted(off) == [1, 10, 25], conns

    def series(key, which):
        means, errs = [], []
        for c in conns:
            vals = which[c][key]
            means.append(statistics.mean(vals))
            errs.append(statistics.stdev(vals) if len(vals) > 1 else 0.0)
        return means, errs

    rps_on, rps_on_e = series("rps", on)
    rps_off, rps_off_e = series("rps", off)
    # sanity: reproduce Table III (rounded)
    assert [round(v) for v in rps_on] == [990, 1578, 1664], rps_on
    assert [round(v, 1) for v in rps_off] == [36.6, 70.1, 68.6], rps_off

    groups = [str(c) for c in conns]
    grouped_bars(
        groups,
        [("Cache enabled", NAVY, rps_on, rps_on_e),
         ("Cache bypassed", ORANGE, rps_off, rps_off_e)],
        "Throughput (requests/s)", "rps", "throughput.png",
    )

    # ---- Fig. 6: index ablation (Table IV data) --------------------------
    doc = load("index-ablation.json")
    runs = {r["label"]: r["trials"] for r in doc["runs"]}
    keys = ["nearby_2km_index_on", "nearby_2km_index_off",
            "nearby_20km_index_on", "nearby_20km_index_off"]
    stats = {}
    for k in keys:
        vals = [t["execution_ms"] for t in runs[k]]
        stats[k] = (statistics.median(vals), min(vals), max(vals))

    # sanity: reproduce Table IV medians (1 dp)
    assert round(stats["nearby_2km_index_on"][0], 1) == 6.9, stats
    assert round(stats["nearby_2km_index_off"][0], 1) == 8.3, stats
    assert round(stats["nearby_20km_index_on"][0], 1) == 26.5, stats
    assert round(stats["nearby_20km_index_off"][0], 1) == 25.2, stats

    import numpy as np
    x = np.arange(2)
    width = 0.36
    fig, ax = plt.subplots(figsize=(3.52, 2.25))
    for i, (label, color, suffix) in enumerate(
        [("Index enabled", NAVY, "index_on"),
         ("Index disabled", ORANGE, "index_off")]
    ):
        med = [stats[f"nearby_{r}km_{suffix}"][0] for r in (2, 20)]
        err_lo = [med[j] - stats[f"nearby_{r}km_{suffix}"][1]
                  for j, r in enumerate((2, 20))]
        err_hi = [stats[f"nearby_{r}km_{suffix}"][2] - med[j]
                  for j, r in enumerate((2, 20))]
        off = (i - 0.5) * width
        bars = ax.bar(x + off, med, width * 0.94, label=label,
                      color=color, edgecolor="black", linewidth=0.5,
                      yerr=[err_lo, err_hi], capsize=2.5,
                      error_kw=dict(elinewidth=0.7, capthick=0.7))
        for j, b in enumerate(bars):
            ax.annotate(f"{med[j]:.1f}",
                        (b.get_x() + b.get_width() / 2, med[j] + err_hi[j]),
                        textcoords="offset points", xytext=(0, 3),
                        ha="center", va="bottom", fontsize=6.5)
    ax.set_xticks(x, ["2 km", "20 km"])
    ax.set_ylabel("Median execution time (ms)")
    ax.set_xlabel("Donor search radius")
    ax.grid(axis="y", color=GRID, linewidth=0.6)
    ax.set_axisbelow(True)
    ax.spines[["top", "right"]].set_visible(False)
    ax.legend(frameon=False, loc="upper left")
    fig.tight_layout(pad=0.4)
    path = os.path.join(FIGS, "index_ablation.png")
    fig.savefig(path, bbox_inches="tight")
    plt.close(fig)
    print("saved", path)


if __name__ == "__main__":
    main()
