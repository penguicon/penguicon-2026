---
layout: layouts/base.njk
title: "Schedule"
description: "Draft schedule for Penguicon 2026."
bodyClass: "page-schedule"
permalink: "/schedule/index.html"
---

# Schedule
The following is a list of fictional events for Penguicon 2026. The only way they'll become real is if _YOU_ make them real!

<section class="schedule-list">
  {% for item in schedule %}
  <article class="schedule-item">
    <header class="schedule-item__header">
      <h2>{{ item.title }}</h2>
      <p class="schedule-item__meta">
        <span class="schedule-item__room">Room: {{ item.room or "TBD" }}</span>
        <span class="schedule-item__time">Time: {{ item.datetime or "TBD" }}</span>
        <span class="schedule-item__tags-inline">Tags: {{ item.tags | join(", ") }}</span>
        <span class="schedule-item__presenters-inline">Presenters: {{ item.programparticipants | join(", ") }}</span>
      </p>
    </header>
    <p class="schedule-item__description">{{ item.description }}</p>
  </article>
  {% endfor %}
</section>
