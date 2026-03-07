---
layout: layouts/base.njk
title: "Hotel"
description: "Reserve your room at Penguicon 2026."
bodyClass: "page-hotel"
permalink: "/hotel/index.html"
---

This year, Penguicon returns to The Westin Southfield Detroit!

No payment is required up front, simply reserve your room now and pay when you check out! You may need to adjust the dates if you do not intend to stay for all four available nights, so please pay attention when selecting your arrival and departure dates. Reach out to [conchair26@penguicon.org](mailto:conchair26@penguicon.org) with any questions!

## Reserve Your Room

<a class="button" href="https://urldefense.proofpoint.com/v2/url?u=https-3A__app.marriott.com_reslink-3Fid-3D1770486678615-26key-3DGRP-26app-3Dresvlink&d=DwMFaQ&c=euGZstcaTDllvimEN8b7jXrwqOf-v5A_CdpgnVfiiMM&r=yKTixzPcaoLuINshgY31m5HpK9MsUEzVHlPTOD_9-L9A2WsJQwP38RgBiMJTb48p&m=TSXhkfSFenwNbuthA3WjXI2OMPjDX4au_eODMoCacXGaLPx6eP7myDafb1cnh0Xl&s=me_xuhQZjUxSUUiD_vQ8Dgk5qN6uQf0lsm1Xnb8gNWg&e=">Reserve Your Room</a>

## Hotel Confirmation Form

Enter the confirmation number from your hotel room reservation email to find out if it's in the Penguicon room block.

<p class="contact__note">Last updated Saturday February 28.</p>

<form class="contact__form hotel-confirmation__form" data-hotel-confirmation-form>
  <div class="contact__field">
    <input id="hotel-confirmation-number" name="confirmation_number" type="text" inputmode="numeric" pattern="[0-9]{8}" maxlength="8" minlength="8" autocomplete="off" required data-hotel-confirmation-input />
  </div>
  <button class="button" type="submit" data-hotel-confirmation-submit>Check Confirmation Number</button>
  <p class="contact__note hotel-confirmation__result contact__field--full" role="status" aria-live="polite" hidden data-hotel-confirmation-result></p>
</form>

## Request Adjacent Rooms

If you and another attendee already have reservations and want your rooms next to each other, submit the details below.

<form class="contact__form" name="hotel-adjacent-rooms" method="POST" data-netlify="true" netlify-honeypot="bot-field">
  <input type="hidden" name="form-name" value="hotel-adjacent-rooms" />
  <p class="contact__hidden">
    <label>Don't fill this out if you're human: <input name="bot-field" /></label>
  </p>
  <div class="contact__field contact__field--full">
    <label for="hotel-submitter-email">Submitter Email</label>
    <input id="hotel-submitter-email" name="submitter_email" type="email" autocomplete="email" required />
  </div>
  <div class="contact__field">
    <label for="hotel-guest-one-name">First Room Name</label>
    <input id="hotel-guest-one-name" name="first_room_name" type="text" autocomplete="name" required />
  </div>
  <div class="contact__field">
    <label for="hotel-guest-one-reservation">First Room Reservation Number</label>
    <input id="hotel-guest-one-reservation" name="first_room_reservation_number" type="text" autocomplete="off" required />
  </div>
  <div class="contact__field">
    <label for="hotel-guest-two-name">Second Room Name</label>
    <input id="hotel-guest-two-name" name="second_room_name" type="text" autocomplete="name" required />
  </div>
  <div class="contact__field">
    <label for="hotel-guest-two-reservation">Second Room Reservation Number</label>
    <input id="hotel-guest-two-reservation" name="second_room_reservation_number" type="text" autocomplete="off" required />
  </div>
  <button class="button" type="submit">Submit Request</button>
</form>

## Looking for a Suite?

Fill out the form in the link below, and we’ll be in touch! (FYI on the room party situation [here](/news/regarding-room-parties/)!)

<a class="button" href="https://forms.gle/PBkMjFov3xV8oXHFA">Suite Request Form</a>

# Hotel Request Form

[Please fill out this form if you have any kind of special request for your room this year at Penguicon.  Want to be on a quiet floor, need a roll out bed, want to throw a room party?  This is your form!](https://docs.google.com/forms/d/12UdWH5f_gPI0Wp-nh-h9l-79sc6sThzlRER4t2MPznw/viewform?edit_requested=true)