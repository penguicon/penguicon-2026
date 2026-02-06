---
layout: layouts/base.njk
title: "Flyers"
description: "Print your own promotional flyers for Penguicon 2026."
bodyClass: "page-flyers"
permalink: "/flyers/index.html"
---

Here are some flyer options for helping us spread the word about Penguicon!

Before you bring these somewhere to advertise, please make sure the event or business is okay with it!

Instructions:
1. Right click on any image
2. Select ‘open image in new tab’
3. Right click again to save
4. Print!

<div class="flyer-image-row" role="list">
  {%- for flyer in collections.flyerImages -%}
    <a class="flyer-image-card" href="{{ flyer.url }}" target="_blank" rel="noopener noreferrer" role="listitem">
      <img class="flyer-image" src="{{ flyer.url }}" alt="{{ flyer.alt }}" loading="lazy" decoding="async">
    </a>
  {%- endfor -%}
</div>
