#!/usr/bin/env python3
"""Render the three paper figures (architecture, workflow, ER diagram) as PNGs.

Output: paper/figs/{architecture,workflow,er}.png
Designed at 400 px/in so they stay crisp at the 3.52 in column width.
"""
import os
from PIL import Image, ImageDraw, ImageFont

FDIR = os.path.join(os.path.dirname(__file__), "fonts")
OUT = os.path.join(os.path.dirname(__file__), "figs")
os.makedirs(OUT, exist_ok=True)

REG = os.path.join(FDIR, "Tinos_400Regular.ttf")
BOLD = os.path.join(FDIR, "Tinos_700Bold.ttf")

def f(size, bold=False):
    return ImageFont.truetype(BOLD if bold else REG, size)

NAVY = (24, 54, 94)
BLUE = (52, 97, 148)
LIGHT = (232, 240, 248)
LIGHT2 = (244, 246, 249)
GRAY = (90, 90, 90)
LINE = (40, 40, 40)
WHITE = (255, 255, 255)
GREEN = (34, 96, 60)
ORANGE = (160, 90, 20)

def arrow(d, pts, width=4, head=14, color=LINE):
    """Polyline with an arrowhead at the final point."""
    for i in range(len(pts) - 1):
        d.line([pts[i], pts[i + 1]], fill=color, width=width)
    x1, y1 = pts[-2]
    x2, y2 = pts[-1]
    import math
    ang = math.atan2(y2 - y1, x2 - x1)
    for da in (math.pi / 7, -math.pi / 7):
        ax = x2 - head * math.cos(ang + da)
        ay = y2 - head * math.sin(ang + da)
        d.line([(x2, y2), (ax, ay)], fill=color, width=width)

def box(d, xy, title, lines=(), fill=LIGHT, outline=NAVY, tsize=30, lsize=25,
        title_fill=NAVY, title_color=WHITE, radius=10, tw=None):
    x0, y0, x1, y1 = xy
    d.rounded_rectangle([x0, y0, x1, y1], radius=radius, fill=fill, outline=outline, width=4)
    tf = f(tsize, bold=True)
    tw = tw or (x1 - x0 - 16)
    # wrap title
    words, cur = title.split(), ""
    tl = []
    for w in words:
        t = (cur + " " + w).strip()
        if d.textlength(t, font=tf) <= tw:
            cur = t
        else:
            if cur:
                tl.append(cur)
            cur = w
    if cur:
        tl.append(cur)
    band = max(int((y1 - y0) * 0.30), len(tl) * (tsize + 6) + 16)
    # title band
    d.rounded_rectangle([x0, y0, x1, y0 + band], radius=radius, fill=title_fill)
    d.rectangle([x0, y0 + band - 12, x1, y0 + band], fill=title_fill)
    ty = y0 + 8
    for ln in tl:
        lw = d.textlength(ln, font=tf)
        d.text(((x0 + x1 - lw) / 2, ty), ln, font=tf, fill=title_color)
        ty += tsize + 6
    # body lines
    bf = f(lsize)
    by = y0 + band + 8
    for ln in lines:
        lw = d.textlength(ln, font=bf)
        if lw <= (x1 - x0 - 14):
            d.text(((x0 + x1 - lw) / 2, by), ln, font=bf, fill=LINE)
        else:
            # shrink to fit
            s = lsize
            while s > 16 and d.textlength(ln, font=f(s)) > (x1 - x0 - 14):
                s -= 1
            sf = f(s)
            lw = d.textlength(ln, font=sf)
            d.text(((x0 + x1 - lw) / 2, by), ln, font=sf, fill=LINE)
            by -= (lsize - s)
        by += lsize + 8

def label(d, xy, text, size=24, color=GRAY, bold=False, anchor=None):
    d.text(xy, text, font=f(size, bold=bold), fill=color, anchor=anchor)

# --------------------------------------------------------------------------
# Figure 1: system architecture  (React -> Node/Express -> PostgreSQL + Redis)
# --------------------------------------------------------------------------
def architecture():
    W, H = 1400, 760
    img = Image.new("RGB", (W, H), WHITE)
    d = ImageDraw.Draw(img)

    # Presentation layer
    box(d, (60, 60, 1340, 200),
        "Presentation Layer — React.js (Vite SPA)",
        ["Role-aware portals for donor, hospital, blood bank, camp organizer, admin",
         "Hash router + route guards · Axios JWT interceptor · PWA service worker"],
        tsize=32, lsize=26)

    # Application layer
    box(d, (60, 300, 1340, 470),
        "Application Layer — Node.js + Express.js",
        ["REST API (93 endpoints) · JWT auth + role authorization · WebSocket rooms",
         "Donor matching (Haversine, progressive radii) · Notifications · Scheduler",
         "Rate limiting · Two-tier cache · Session denylist (Redis-optional)"],
        fill=(236, 244, 236), outline=GREEN, title_fill=GREEN, tsize=32, lsize=26)

    # Data layer: two boxes
    box(d, (60, 560, 690, 720),
        "PostgreSQL (persistent)",
        ["Users, donors, hospitals, requests, responses,",
         "matches, donations, notifications, camps, stock"],
        fill=LIGHT, outline=NAVY, title_fill=NAVY, tsize=30, lsize=24)
    box(d, (770, 560, 1340, 720),
        "Redis (ephemeral, TTL-bound)",
        ["Query cache · OTP codes (EX 300 s) · cooldowns",
         "Session denylist · rate-limit windows · pub/sub"],
        fill=(252, 240, 232), outline=ORANGE, title_fill=ORANGE, tsize=30, lsize=24)

    # arrows
    arrow(d, [(700, 200), (700, 296)], width=5, head=16)
    label(d, (714, 232), "HTTPS / JSON (JWT)", size=24, color=GREEN, bold=True)
    arrow(d, [(700, 470), (700, 556)], width=5, head=16)
    label(d, (714, 496), "SQL (parameterized)", size=24, color=NAVY, bold=True)
    # cache arrow sideways from app layer down-right
    arrow(d, [(1050, 470), (1050, 556)], width=5, head=16, color=ORANGE)
    label(d, (1064, 496), "cache / OTP / limits", size=24, color=ORANGE, bold=True)
    # postgres <-> redis complement
    arrow(d, [(690, 645), (766, 645)], width=4, head=14, color=GRAY)
    label(d, (700, 612), "TTL expiry", size=22, color=GRAY)

    img.save(os.path.join(OUT, "architecture.png"))

# --------------------------------------------------------------------------
# Figure 2: end-to-end workflow
# --------------------------------------------------------------------------
def workflow():
    W, H = 1400, 620
    img = Image.new("RGB", (W, H), WHITE)
    d = ImageDraw.Draw(img)

    stages = [
        ("1. Request", ["Hospital creates an", "emergency blood request",
                        "(group, units, urgency,", "deadline, location)"], NAVY),
        ("2. Matching", ["Eligibility + availability", "filter → Haversine distance",
                         "→ progressive radii", "2/5/10/15/20 km → score"], BLUE),
        ("3. Donor Response", ["Donors accept or decline;",
                               "responses stored per", "request and donor"], GREEN),
        ("4. Hospital Selection", ["Hospital compares", "responders, selects one;",
                                   "request → MATCHED"], ORANGE),
        ("5. Completion", ["Donation recorded at the", "facility; request →",
                           "COMPLETED"], (120, 50, 90)),
        ("6. History", ["donation_history row +", "notifications; donor and",
                        "hospital archives"], GRAY),
    ]
    n = len(stages)
    gap = 26
    bw = (W - 2 * 40 - gap * (n - 1)) // n
    y0, y1 = 150, 450
    xs = []
    for i, (title, lines, col) in enumerate(stages):
        x0 = 40 + i * (bw + gap)
        xs.append((x0, x0 + bw))
        box(d, (x0, y0, x0 + bw, y1), title, lines,
            fill=LIGHT2, outline=col, title_fill=col, tsize=27, lsize=22)
        if i:
            ax0 = xs[i - 1][1]
            arrow(d, [(ax0 + 2, (y0 + y1) // 2), (x0 - 2, (y0 + y1) // 2)],
                  width=5, head=15)
    label(d, (W // 2, 60), "BloodLink End-to-End Emergency Request Workflow",
          size=36, color=NAVY, bold=True, anchor="mm")
    label(d, (W // 2, 560),
          "State path: OPEN → MATCHED → COMPLETED  ·  every transition emits a notification",
          size=26, color=GRAY, anchor="mm")
    img.save(os.path.join(OUT, "workflow.png"))

# --------------------------------------------------------------------------
# Figure 3: entity–relationship diagram
# --------------------------------------------------------------------------
def er():
    W, H = 1400, 1160
    img = Image.new("RGB", (W, H), WHITE)
    d = ImageDraw.Draw(img)

    def table(name, xy, cols, col_color=NAVY, idx=None):
        x0, y0, x1, y1 = xy
        tlines = name.split("\n")
        hh = 46 + 30 * (len(tlines) - 1)
        d.rounded_rectangle([x0, y0, x1, y1], radius=8, fill=WHITE, outline=col_color, width=4)
        d.rounded_rectangle([x0, y0, x1, y0 + hh], radius=8, fill=col_color)
        d.rectangle([x0, y0 + hh - 12, x1, y0 + hh], fill=col_color)
        tf = f(26, bold=True)
        for li, ln in enumerate(tlines):
            lw = d.textlength(ln, font=tf)
            d.text(((x0 + x1 - lw) / 2, y0 + 6 + li * 30), ln, font=tf, fill=WHITE)
        bf = f(23)
        by = y0 + hh + 8
        for c in cols:
            d.text((x0 + 12, by), c, font=bf, fill=LINE)
            by += 30
        if idx:
            isz = 21
            while isz > 15 and d.textlength(idx, font=f(isz)) > (x1 - x0 - 24):
                isz -= 1
            d.text((x0 + 12, by + 2), idx, font=f(isz), fill=col_color)

    import math
    def seg(p1, p2, color=LINE, dash=False, width=3):
        if dash:
            x1, y1 = p1; x2, y2 = p2
            dist = math.hypot(x2 - x1, y2 - y1)
            steps = max(int(dist / 14), 2)
            for i in range(0, steps, 2):
                a = i / steps; b = min((i + 1) / steps, 1.0)
                d.line([(x1 + (x2 - x1) * a, y1 + (y2 - y1) * a),
                        (x1 + (x2 - x1) * b, y1 + (y2 - y1) * b)], fill=color, width=width)
        else:
            d.line([p1, p2], fill=color, width=width)

    def foot(p_from, p_to, color=LINE):
        """crow's foot at the p_to end, pointing back along the line"""
        ang = math.atan2(p_to[1] - p_from[1], p_to[0] - p_from[0])
        for da in (-0.5, 0.0, 0.5):
            ex = p_to[0] - 18 * math.cos(ang + da)
            ey = p_to[1] - 18 * math.sin(ang + da)
            d.line([p_to, (ex, ey)], fill=color, width=3)

    def one(p_from, p_to, color=LINE):
        """small perpendicular tick near the p_from end"""
        ang = math.atan2(p_to[1] - p_from[1], p_to[0] - p_from[0])
        mx = p_from[0] + 22 * math.cos(ang)
        my = p_from[1] + 22 * math.sin(ang)
        nx, ny = -math.sin(ang) * 11, math.cos(ang) * 11
        d.line([(mx - nx, my - ny), (mx + nx, my + ny)], fill=color, width=4)

    def path(pts, color=LINE, dash=False):
        for i in range(len(pts) - 1):
            seg(pts[i], pts[i + 1], color=color, dash=dash)
        foot(pts[-2], pts[-1], color=color)
        one(pts[0], pts[1], color=color)

    def card(xy, text, color=LINE):
        label(d, xy, text, size=22, color=color, bold=True, anchor="mm")

    label(d, (W // 2, 46), "BloodLink Core Database Design (PostgreSQL)",
          size=36, color=NAVY, bold=True, anchor="mm")

    # ---------------- table boxes (coords chosen for clear routing) -------
    table("users", (60, 100, 400, 345),
          ["user_id  PK", "email · password_hash", "role · status",
           "otp verified flags", "full_name · phone"],
          idx="idx_users_email_role")
    table("notifications", (520, 100, 880, 310),
          ["notification_id  PK", "user_id  FK → users", "related_request_id",
           "type · is_read · created_at"],
          col_color=(110, 70, 130), idx="idx_notification_user (user,read,ts)")
    table("blood_requests", (960, 100, 1340, 345),
          ["request_id  PK", "hospital_id  FK → hospitals", "blood_group · units",
           "urgency · required_by", "status · created_at"],
          col_color=ORANGE, idx="idx_request_status_created")
    table("donors", (60, 415, 400, 690),
          ["donor_id  PK", "user_id  FK → users", "blood_group · city",
           "latitude · longitude", "available_for_requests", "eligibility_status"],
          col_color=GREEN, idx="idx_donor_geo (bg,avail,elig,lat,lng)")
    table("blood_request_\nmatches", (520, 470, 880, 745),
          ["match_id  PK", "request_id  FK → requests", "donor_id  FK → donors",
           "radius_km · distance_km", "priority_score · status"],
          col_color=BLUE, idx="idx_match_request · UNIQUE(req,donor)")
    table("blood_request_\nresponses", (960, 470, 1340, 700),
          ["response_id  PK", "request_id  FK → requests", "donor_id  FK → donors",
           "status · responded_at"],
          col_color=GREEN, idx="idx_response_request / _donor")
    table("hospitals", (60, 755, 400, 1000),
          ["hospital_id  PK", "user_id  FK → users", "city · latitude · longitude",
           "abdm_facility_id", "verified · source"],
          col_color=BLUE, idx="idx_hospital_user")
    table("donation_history", (520, 795, 880, 1040),
          ["donation_id  PK", "donor_id  FK → donors", "hospital_id  FK → hospitals",
           "request_id  FK (nullable)", "blood_group · units · donated_at"],
          col_color=(120, 50, 90), idx="idx_donation_donor / _hospital")

    # ---------------- relationships (orthogonal, never through boxes) ----
    # users 1..N donors  (vertical in the gap below users)
    path([(230, 345), (230, 411)], color=GREEN)
    card((203, 368), "1", GREEN); card((257, 392), "N", GREEN)

    # users 1..N hospitals  (left margin corridor)
    path([(60, 260), (24, 260), (24, 860), (60, 860)], color=BLUE)
    card((46, 240), "1", BLUE); card((46, 838), "N", BLUE)

    # users 1..N notifications  (horizontal gap)
    path([(400, 170), (516, 170)], color=(110, 70, 130))
    card((424, 148), "1", (110, 70, 130)); card((490, 148), "N", (110, 70, 130))

    # hospitals 1..N blood_requests  (right of hospitals, up the 880–960 corridor)
    path([(400, 760), (940, 760), (940, 300), (956, 300)], color=ORANGE)
    card((424, 736), "1", ORANGE); card((922, 348), "N", ORANGE)

    # blood_requests 1..N responses  (vertical gap)
    path([(1150, 345), (1150, 466)], color=GREEN)
    card((1122, 375), "1", GREEN); card((1178, 440), "N", GREEN)

    # blood_requests 1..N matches  (down from requests bottom, left along y=400)
    path([(1050, 345), (1050, 400), (760, 400), (760, 466)], color=BLUE)
    card((1078, 374), "1", BLUE); card((730, 452), "N", BLUE)

    # donors 1..N responses  (right of donors, dip below matches, up into responses)
    path([(400, 620), (455, 620), (455, 775), (905, 775), (905, 640), (956, 640)], color=GREEN)
    card((424, 596), "1", GREEN); card((930, 664), "N", GREEN)

    # donors 1..N matches  (short diagonal in the gap)
    path([(400, 500), (516, 518)], color=BLUE)
    card((420, 474), "1", BLUE); card((492, 548), "N", BLUE)

    # donors 1..N donation_history  (corridor x=440, along y=900)
    path([(400, 640), (440, 640), (440, 915), (516, 915)], color=(120, 50, 90))
    card((416, 668), "1", (120, 50, 90)); card((480, 891), "N", (120, 50, 90))

    # hospitals 1..N donation_history  (straight across at y=960)
    path([(400, 960), (516, 960)], color=(120, 50, 90))
    card((424, 940), "1", (120, 50, 90)); card((486, 986), "N", (120, 50, 90))

    # blood_requests (nullable) .. donation_history  (dashed, right margin)
    path([(1345, 300), (1372, 300), (1372, 890), (884, 890)], color=GRAY, dash=True)
    card((1358, 278), "1", GRAY)
    label(d, (1050, 745), "request_id nullable FK (SET NULL)", size=21, color=GRAY)

    label(d, (W // 2, 1085),
          "1 = one row · N = many rows  ·  dashed = ON DELETE SET NULL  ·  solid = ON DELETE CASCADE",
          size=24, color=GRAY, anchor="mm")
    label(d, (W // 2, 1125),
          "Hot donor search: idx_donor_geo drives the bounding-box pre-filter before great-circle scoring",
          size=24, color=NAVY, bold=True, anchor="mm")
    img.save(os.path.join(OUT, "er.png"))

if __name__ == "__main__":
    architecture()
    workflow()
    er()
    for n in ("architecture", "workflow", "er"):
        p = os.path.join(OUT, n + ".png")
        print("saved", p, Image.open(p).size)
