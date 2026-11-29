"""Generate original SVG placeholder illustrations, not product photography."""
from pathlib import Path
colors=[('#dfd6bf','#946449','#c6ac70'),('#243536','#40372c','#bbaf8d'),('#355048','#9d9f91','#c7bba2'),('#c5b48b','#a8a89d','#aa905d'),('#e0d7b9','#66715a','#b9a675'),('#234651','#8e9693','#c8c5ac')]
for index,(dial,strap,metal) in enumerate(colors):
 dark=index in [1,2,5]
 ink='#e8dfc7' if dark else '#353a32'
 ticks=''.join(f'<line x1="300" y1="179" x2="300" y2="{190 if n%5 else 199}" stroke="{ink}" stroke-width="{1 if n%5 else 3}" transform="rotate({n*6} 300 360)" opacity="{.5 if n%5 else .9}"/>' for n in range(60))
 links=''.join(f'<path d="M232 {y} Q300 {y+8} 368 {y}" fill="none" stroke="#111" opacity=".14" stroke-width="3"/>' for y in [*range(15,180,18),*range(540,715,18)]) if index in [2,3,5] else ''
 art=f'''<svg xmlns="http://www.w3.org/2000/svg" width="600" height="720" viewBox="0 0 600 720" role="img" aria-label="Original illustrative demo watch">
 <defs><linearGradient id="strap" x1="0" x2="1"><stop stop-color="{strap}"/><stop offset=".45" stop-color="{strap}"/><stop offset=".7" stop-color="#ffffff" stop-opacity=".14"/><stop offset="1" stop-color="{strap}"/></linearGradient><linearGradient id="case" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f8edce"/><stop offset=".2" stop-color="{metal}"/><stop offset=".48" stop-color="#f7f0db"/><stop offset=".65" stop-color="{metal}"/><stop offset="1" stop-color="#5e5d53"/></linearGradient><radialGradient id="dial"><stop stop-color="{dial}"/><stop offset=".8" stop-color="{dial}"/><stop offset="1" stop-color="#121a17" stop-opacity=".95"/></radialGradient><linearGradient id="glass"><stop stop-color="#fff" stop-opacity=".11"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".03"/></linearGradient></defs>
 <path d="M242 3 Q300 -6 358 3 L374 238 H226Z M226 482 H374 L358 717 Q300 725 242 717Z" fill="url(#strap)" stroke="#25291f" stroke-opacity=".3" stroke-width="3"/>
 {links}<path d="M242 15 L252 232 M358 15 L348 232 M252 488 L242 705 M348 488 L358 705" stroke="#e6d0a5" stroke-width="2" stroke-dasharray="4 5" opacity=".5"/>
 <path d="M211 223 L222 165 Q240 156 252 166 L259 227 M341 227 L348 166 Q360 156 378 165 L389 223 M211 497 L222 555 Q240 564 252 554 L259 493 M341 493 L348 554 Q360 564 378 555 L389 497" fill="url(#case)"/>
 <rect x="489" y="340" width="29" height="40" rx="7" fill="url(#case)"/><path d="M497 343V377 M503 343V377 M509 343V377" stroke="#4d503f" opacity=".4"/>
 <circle cx="300" cy="360" r="200" fill="url(#case)" stroke="#474b3b" stroke-width="2"/><circle cx="300" cy="360" r="188" fill="url(#case)" stroke="#f7edce" stroke-width="2"/><circle cx="300" cy="360" r="182" fill="url(#dial)"/><circle cx="300" cy="360" r="174" fill="none" stroke="{ink}" stroke-opacity=".2"/>{ticks}
 <text x="300" y="282" text-anchor="middle" fill="{ink}" font-family="Georgia,serif" font-size="19" letter-spacing="2">CHRONOLUX</text><text x="300" y="303" text-anchor="middle" fill="{ink}" font-family="Arial,sans-serif" font-size="8" letter-spacing="3">DEMO COLLECTION</text>
 <rect x="404" y="347" width="35" height="26" fill="#e9e5d6" stroke="{metal}" stroke-width="2"/><text x="421" y="366" text-anchor="middle" fill="#32352d" font-family="Georgia,serif" font-size="18">21</text>
 <text x="300" y="440" text-anchor="middle" fill="{ink}" font-family="Arial,sans-serif" font-size="8" letter-spacing="2">ILLUSTRATION</text>
 <path d="M293 368 L238 255 L248 250 L307 353Z" fill="{metal}" stroke="{ink}" stroke-width="1"/><path d="M295 353 L421 287 L426 295 L306 367Z" fill="{metal}" stroke="{ink}" stroke-width="1"/>
 <line x1="300" y1="395" x2="300" y2="216" stroke="#ae6b42" stroke-width="2" transform="rotate(170 300 360)"/><circle cx="300" cy="360" r="9" fill="url(#case)"/><circle cx="300" cy="360" r="3" fill="#474d3d"/><circle cx="300" cy="360" r="180" fill="url(#glass)"/>
 </svg>'''
 Path(f'frontend/public/watch-{index}.svg').write_text(art)
 if index==0:Path('frontend/public/watch-hero.svg').write_text(art)
