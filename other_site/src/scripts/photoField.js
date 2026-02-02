/**
 * PhotoField Component
 * Renders and manages the Photo field (long-text data URL storage)
 */
(function(global){
  class PhotoField {
    constructor(ui, state, config){
      this.ui = ui;
      this.state = state;
      this.config = config || (typeof DashboardConfiguration !== 'undefined' ? DashboardConfiguration.getInstance() : null);
      this.value = '';
      this.fieldName = 'Photo';
    }

    getRules(){
      const rule = this.config ? this.config.getFieldRule(this.fieldName) : null;
      return {
        maxDim: rule?.maxDim || 512,
        targetChars: rule?.targetChars || 90000
      };
    }

    getValue(){ return this.value; }

    async render(field, data, container){
      const fieldContainer = this.ui.createFieldContainer(field);

      // Wrapper
      const wrapper = document.createElement('div');
      wrapper.className = 'photo-field';

      // Preview
      const preview = document.createElement('div');
      preview.className = 'photo-preview';
      const img = document.createElement('img');
      img.alt = 'Current photo';
      preview.appendChild(img);

      // Actions
      const actions = document.createElement('div');
      actions.className = 'photo-actions';

      const fileLabel = document.createElement('label');
      fileLabel.className = 'form-field-label';
      fileLabel.textContent = 'Upload a new photo';
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/*';
      fileInput.className = 'form-input attachment-file';
      fileInput.id = 'attachment-file-Photo';
      fileInput.name = 'attachment-file-Photo';

      const clearWrap = document.createElement('div');
      clearWrap.className = 'form-field-container checkbox';
      const clearInput = document.createElement('input');
      clearInput.type = 'checkbox';
      clearInput.id = 'attachment-clear-Photo';
      clearInput.name = 'attachment-clear-Photo';
      clearInput.className = 'form-checkbox';
      const clearLabel = document.createElement('label');
      clearLabel.htmlFor = clearInput.id;
      clearLabel.className = 'form-field-label checkbox';
      clearLabel.textContent = 'Remove existing photo';
      clearWrap.appendChild(clearInput);
      clearWrap.appendChild(clearLabel);

      const note = document.createElement('div');
      note.className = 'form-help-text';
      note.textContent = 'Tip: Choose an image file. We will store a compact data image in your record.';

      actions.appendChild(fileLabel);
      actions.appendChild(fileInput);
      actions.appendChild(clearWrap);
      actions.appendChild(note);

      // Hidden value holder (string)
      const hidden = document.createElement('input');
      hidden.type = 'text';
      hidden.id = field.id; // 'Photo'
      hidden.name = field.id;
      hidden.style.display = 'none';

      // Initial
      const raw = data ? (data[field.name] ?? data[field.id]) : undefined;
      if (typeof raw === 'string') {
        this.value = raw;
      } else if (Array.isArray(raw) && raw.length > 0) {
        this.value = raw[0]?.thumbnails?.large?.url || raw[0]?.url || '';
      }
      if (this.value) {
        hidden.value = this.value;
        img.src = this.value;
        img.style.display = 'block';
      } else {
        img.style.display = 'none';
      }

      // Events
      fileInput.addEventListener('change', async () => {
        if (fileInput.files && fileInput.files[0]) {
          const rules = this.getRules();
          const out = await global.PhotoUtils.createDataUrl(fileInput.files[0], rules);
          if (out) {
            this.value = out;
            hidden.value = out;
            img.src = out;
            img.style.display = 'block';
            this.state.setFormDirty('Photo', true);
            this.ui.updateFixedSaveButtonVisibility();
          }
        }
      });

      clearInput.addEventListener('change', () => {
        if (clearInput.checked) {
          this.value = '';
          hidden.value = '';
          img.style.display = 'none';
        }
        this.state.setFormDirty('Photo', true);
        this.ui.updateFixedSaveButtonVisibility();
      });

      wrapper.appendChild(preview);
      wrapper.appendChild(actions);
      fieldContainer.appendChild(wrapper);
      fieldContainer.appendChild(hidden);
      container.appendChild(fieldContainer);

      // register with UI so collectFormData picks it up reliably
      if (this.ui && typeof this.ui.registerField === 'function') {
        this.ui.registerField(this.fieldName, () => this.getValue());
      }

      return { element: fieldContainer, input: hidden };
    }
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PhotoField;
  } else {
    global.PhotoField = PhotoField;
  }
})(typeof window !== 'undefined' ? window : globalThis);

