"""
iWallet — Image Generator
Creates shareable financial insight images using Pillow.
"""

import io
import os
from PIL import Image, ImageDraw, ImageFont

# Paths
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES_DIR = os.path.join(BASE_DIR, 'res')
FONT_DIR = os.path.join(RES_DIR, 'fonts')
LOGO_PATH = os.path.join(BASE_DIR, 'static', 'img', 'logo.png')

# Image dimensions (Instagram story-friendly)
IMG_WIDTH = 1080
IMG_HEIGHT = 1920


def get_font(size, bold=False):
    """Load Inter font at given size. Falls back to default if not found."""
    font_file = 'Inter-Bold.ttf' if bold else 'Inter-Regular.ttf'
    font_path = os.path.join(FONT_DIR, font_file)
    try:
        return ImageFont.truetype(font_path, size)
    except (IOError, OSError):
        try:
            return ImageFont.truetype('/System/Library/Fonts/Helvetica.ttc', size)
        except (IOError, OSError):
            return ImageFont.load_default()


def create_gradient(width, height, colors):
    """Create a vertical gradient background image with multiple stops."""
    img = Image.new('RGB', (width, height))
    draw = ImageDraw.Draw(img)

    n = len(colors)
    if n < 2:
        img.paste(colors[0], [0, 0, width, height])
        return img

    section_h = height // (n - 1)
    for i in range(n - 1):
        c1 = colors[i]
        c2 = colors[i+1]
        start_y = i * section_h
        end_y = (i + 1) * section_h if i < n - 2 else height
        
        for y in range(start_y, end_y):
            ratio = (y - start_y) / (end_y - start_y)
            r = int(c1[0] + (c2[0] - c1[0]) * ratio)
            # Fix: Use the correct color stop logic
            g = int(c1[1] + (c2[1] - c1[1]) * ratio)
            b = int(c1[2] + (c2[2] - c1[2]) * ratio)
            draw.line([(0, y), (width, y)], fill=(r, g, b))

    return img


def add_logo(img, x, y, size=130):
    """Overlay the iWallet logo (SVG/PNG) onto the image."""
    try:
        # For server-side, we usually use PNG logo as Pillow SVG support is limited
        logo = Image.open(LOGO_PATH).convert('RGBA')
        logo = logo.resize((size, size), Image.Resampling.LANCZOS)
        img.paste(logo, (x, y), logo)
    except (IOError, OSError):
        # Draw fallback
        draw = ImageDraw.Draw(img)
        draw.ellipse([x, y, x + size, y + size], fill=(46, 204, 113))


def _format_val(val, total, hide_values=False):
    """Format value as currency or percentage."""
    if hide_values:
        pct = (val / total * 100) if total > 0 else 0
        return f"{pct:.0f}%"
    return f"₱{val:,.0f}"


def draw_text_centered(draw, text, y, font, fill='white', width=IMG_WIDTH):
    """Draw text horizontally centered."""
    bbox = draw.textbbox((0, 0), text, font=font)
    text_width = bbox[2] - bbox[0]
    x = (width - text_width) // 2
    draw.text((x, y), text, fill=fill, font=font)


def _draw_wrapped_text(draw, text, y, font, fill='white', max_width=900, align='center'):
    """Draw text wrapped to fit within max_width."""
    words = text.split()
    lines = []
    current_line = ''

    for word in words:
        test_line = f"{current_line} {word}".strip()
        bbox = draw.textbbox((0, 0), test_line, font=font)
        if bbox[2] - bbox[0] <= max_width:
            current_line = test_line
        else:
            if current_line:
                lines.append(current_line)
            current_line = word

    if current_line:
        lines.append(current_line)

    line_height = font.size + 15
    for i, line in enumerate(lines):
        if align == 'center':
            draw_text_centered(draw, line, y + i * line_height, font, fill=fill)
        else:
            draw.text(( (IMG_WIDTH - max_width)//2, y + i * line_height), line, fill=fill, font=font)


def _draw_glass_card(img, draw, x, y, w, h, is_light=False):
    """Draw a semi-transparent 'glass' card."""
    overlay = Image.new('RGBA', (w, h), (255, 255, 255, 0))
    o_draw = ImageDraw.Draw(overlay)
    bg_color = (255, 255, 255, 190) if is_light else (255, 255, 255, 25)
    o_draw.rounded_rectangle((0, 0, w, h), radius=48, fill=bg_color)
    img.paste(overlay, (x, y), overlay)


# ─── Template Definitions ────────────────────────────────────────────────────

def template_standard(username, title, text, month, income, expenses, balance, categories, template_id=4, extra=None, hide_values=False):
    """Refined standard template with mesh-like feel and new fun layouts."""
    colors = {
        1: [(43, 0, 0), (10, 10, 10)],      # Alert
        4: [(15, 23, 42), (30, 41, 59)],   # Summary
        13: [(15, 23, 42), (30, 27, 75)],  # Salary
        14: [(30, 27, 75), (49, 46, 129)], # Hobby
        15: [(49, 46, 129), (30, 27, 75)], # Quiz
        16: [(127, 29, 29), (69, 10, 10)], # Versus
        17: [(6, 78, 59), (2, 44, 34)],     # Damage
    }
    
    accents = {
        1: (255, 77, 77), 4: (96, 165, 250), 13: (255, 77, 77),
        14: (244, 114, 182), 15: (251, 191, 36), 16: (248, 113, 113),
        17: (74, 222, 128)
    }

    is_light = (template_id == 9)
    grad_colors = colors.get(template_id, colors.get(4))
    accent = accents.get(template_id, accents.get(4))
    
    bg = create_gradient(IMG_WIDTH, IMG_HEIGHT, grad_colors)
    draw = ImageDraw.Draw(bg)

    # Logo & App Name
    add_logo(bg, IMG_WIDTH // 2 - 65, 140, 130)
    app_name_color = (15, 23, 42) if is_light else (255, 255, 255)
    draw_text_centered(draw, 'IWALLET', 335, get_font(44, bold=True), fill=app_name_color)

    # Title & Content (with dynamic placeholders)
    title = title
    text = text
    if extra and 'val' in extra:
        formatted = _format_val(extra['val'], income, hide_values)
        title = title.replace('{val}', formatted)
        text = text.replace('{val}', formatted)

    # Emoji Sticker
    draw_text_centered(draw, "✨", 450, get_font(140))

    # Title
    draw_text_centered(draw, title, 580, get_font(78, bold=True), fill=accent if not is_light else (15, 23, 42))

    # Content
    content_color = (51, 65, 85) if is_light else (255, 255, 255, 220)
    _draw_wrapped_text(draw, text, 780, get_font(48), fill=content_color, max_width=880)

    # Stats Card / Layouts
    stats_y = int(IMG_HEIGHT * 0.55)
    
    if template_id in [13, 17] and extra and 'items' in extra:
        start_y = stats_y + 80
        for i, item in enumerate(extra['items'][:4]):
            y = start_y + i * 100
            draw.text((120, y), item['name'], fill=app_name_color, font=get_font(40, bold=True))
            val_t = _format_val(item['val'], income, hide_values)
            tw = draw.textlength(val_t, font=get_font(40))
            draw.text((IMG_WIDTH - 120 - tw, y), val_t, fill=content_color, font=get_font(40))
        
        caption = "“That was fast.”" if template_id == 13 else "“It was NOT small.”"
        draw_text_centered(draw, caption, stats_y + 480, get_font(40))

    elif template_id == 14 and extra:
        _draw_glass_card(bg, draw, 80, stats_y, IMG_WIDTH - 160, 400, is_light)
        draw_text_centered(draw, "SUSPECT", stats_y + 80, get_font(32, bold=True), fill=(100, 116, 139))
        draw_text_centered(draw, extra.get('suspect', username), stats_y + 145, get_font(54, bold=True))
        dmg_t = _format_val(extra.get('damage', 0), income, hide_values)
        draw_text_centered(draw, dmg_t, stats_y + 260, get_font(90, bold=True), fill=accent)
        draw_text_centered(draw, f"SPENT ON {extra.get('hobby', 'Hobby').upper()}", stats_y + 330, get_font(32, bold=True))

    elif template_id == 16 and extra:
        # VS Layout
        _draw_glass_card(bg, draw, 100, stats_y, 400, 300, is_light)
        draw.text((150, stats_y + 60), "EXPECTATION", fill=(100, 116, 139), font=get_font(24, bold=True))
        exp_t = _format_val(extra.get('expected', 0), income, hide_values)
        draw.text((150, stats_y + 130), exp_t, fill=app_name_color, font=get_font(48, bold=True))

        _draw_glass_card(bg, draw, IMG_WIDTH - 500, stats_y, 400, 300, is_light)
        draw.text((IMG_WIDTH - 450, stats_y + 60), "REALITY", fill=(100, 116, 139), font=get_font(24, bold=True))
        act_t = _format_val(extra.get('actual', 0), income, hide_values)
        draw.text((IMG_WIDTH - 450, stats_y + 130), act_t, fill=accent, font=get_font(48, bold=True))
        
        draw_text_centered(draw, "VS", stats_y + 140, get_font(80, bold=True))

    else:
        # Default stats row
        _draw_glass_card(bg, draw, 80, stats_y, IMG_WIDTH - 160, 420, is_light)
        col_w = (IMG_WIDTH - 200) // 3
        for i, (label, val, color) in enumerate([
            ('INCOME', income, (48, 209, 88)),
            ('EXPENSES', expenses, (239, 68, 68)),
            ('BALANCE', balance, (56, 189, 248) if balance >= 0 else (239, 68, 68))
        ]):
            cx = 100 + col_w * i + col_w // 2
            draw_text_centered(draw, label, stats_y + 80, get_font(30, bold=True), fill=(100, 116, 139))
            val_t = _format_val(val, income, hide_values)
            draw_text_centered(draw, val_t, stats_y + 150, get_font(52, bold=True), fill=color)

    # Footer
    footer_y = IMG_HEIGHT - 220
    draw.line([(150, footer_y), (IMG_WIDTH - 150, footer_y)], fill=(255,255,255,40), width=2)
    draw_text_centered(draw, f"@{username}  •  {month}", footer_y + 80, get_font(36, bold=True), fill=app_name_color)
    draw_text_centered(draw, "Generated with iWallet", footer_y + 130, get_font(28), fill=(100, 116, 139))

    return bg


# Mapping
TEMPLATES = {
    i: lambda *a, tid=i, **k: template_standard(*a, **k, template_id=tid) for i in range(1, 18)
}


def generate_share_image(template_id, username, title, text, month, income, expenses, balance, categories, extra=None, hide_values=False):
    """
    Generate a shareable image using the specified template.
    Returns a BytesIO buffer containing the PNG image.
    """
    template_fn = TEMPLATES.get(template_id, TEMPLATES[4])

    img = template_fn(
        username=username,
        title=title,
        text=text,
        month=month,
        income=income,
        expenses=expenses,
        balance=balance,
        categories=categories,
        extra=extra,
        hide_values=hide_values
    )

    buffer = io.BytesIO()
    img.save(buffer, format='PNG', quality=95)
    buffer.seek(0)
    return buffer
