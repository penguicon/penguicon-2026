---
layout: layouts/base.njk
title: "Feedback"
description: "Share your Penguicon 2026 feedback with the convention team."
bodyClass: "page-feedback"
permalink: "/feedback/index.html"
---

<section class="contact section section--roomy" aria-labelledby="feedback-title">
  <div class="contact__grid">
    <div class="contact__panel panel">
      <h1 id="feedback-title">Tell us how Penguicon 2026 went</h1>
      <p class="contact__note">This form is for general post-con feedback. Leave your name and email blank if you would rather stay anonymous.</p>
      <p class="contact__note">If you need help with urgent accessibility, safety, or Code of Conduct issues, use the <a href="/contact/">Contact page</a> or the reporting information on the <a href="/coc/">Code of Conduct page</a> instead.</p>
      <form class="contact__form" name="post-con-feedback-2026" method="POST" action="/feedback/thanks/" data-netlify="true" netlify-honeypot="bot-field" data-feedback-form>
        <input type="hidden" name="form-name" value="post-con-feedback-2026" />
        <p class="contact__hidden">
          <label>Don't fill this out if you're human: <input name="bot-field" /></label>
        </p>
        <div class="contact__field">
          <label for="feedback-overall-rating">Overall Rating</label>
          <select id="feedback-overall-rating" name="overall_rating" required>
            <option value="" selected disabled>Select a rating</option>
            <option value="1">Worse off</option>
            <option value="2">Uneasy about it</option>
            <option value="3">No perceptible change</option>
            <option value="4">Pleased</option>
            <option value="5">Extremely positive</option>
          </select>
        </div>
        <div class="contact__field">
          <label for="feedback-would-recommend">Would You Recommend Penguicon?</label>
          <select id="feedback-would-recommend" name="would_recommend" required>
            <option value="" selected disabled>Select an answer</option>
            <option value="yes">Yes</option>
            <option value="maybe">Maybe</option>
            <option value="no">No</option>
          </select>
        </div>
        <div class="contact__field contact__field--full">
          <label for="feedback-best-part">Best Part</label>
          <textarea id="feedback-best-part" name="best_part" rows="5" required></textarea>
        </div>
        <div class="contact__field contact__field--full">
          <label for="feedback-improvements">What Should We Improve?</label>
          <textarea id="feedback-improvements" name="improvements" rows="5" required></textarea>
        </div>
        <div class="contact__field contact__field--full">
          <label for="feedback-creative-idea">What creative idea would make Penguicon even more exciting?</label>
          <textarea id="feedback-creative-idea" name="creative_idea" rows="5" required></textarea>
        </div>
        <div class="contact__field">
          <label for="feedback-department">Department</label>
          <select id="feedback-department" name="department">
            <option value="" selected>No specific department</option>
            <option value="programming">Programming</option>
            <option value="hotel">Hotel</option>
            <option value="registration">Registration</option>
            <option value="ops">Ops</option>
            <option value="volunteers">Volunteers</option>
            <option value="accessibility">Accessibility</option>
            <option value="vendors">Vendors</option>
            <option value="other">Other</option>
          </select>
        </div>
        <div class="contact__field">
          <label for="feedback-name">Name</label>
          <input id="feedback-name" name="name" type="text" autocomplete="name" />
        </div>
        <div class="contact__field contact__field--full">
          <label for="feedback-department-comment">Department Comment</label>
          <textarea id="feedback-department-comment" name="department_comment" rows="4"></textarea>
        </div>
        <div class="contact__field">
          <label for="feedback-email">Email</label>
          <input id="feedback-email" name="email" type="email" autocomplete="email" />
        </div>
        <div class="contact__field contact__field--full contact__field--checkbox">
          <label for="feedback-follow-up">
            <input id="feedback-follow-up" name="ok_to_follow_up" type="checkbox" value="yes" />
            It is okay to contact me about this feedback.
          </label>
        </div>
        <button class="button" type="submit">Send Feedback</button>
        <p class="contact__note" role="status" aria-live="polite" hidden data-feedback-form-status></p>
      </form>
    </div>
  </div>
</section>

<script src="/assets/feedback-form.js" defer></script>
