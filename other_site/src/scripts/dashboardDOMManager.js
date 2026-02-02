/**
 * Dashboard DOM Manager
 * Centralized DOM element access and manipulation
 */

class DashboardDOMManager {
  constructor() {
    this.elements = new Map();
    this.observers = new Map();
  }

  /**
   * Initialize and cache DOM elements
   */
  init() {
    // Core elements
    this.cacheElement('accessKeyInput', 'accessKey');
    this.cacheElement('loginSection', 'login');
    this.cacheElement('dashboardSection', 'dashboard');
    this.cacheElement('alertSection', 'alert');
    this.cacheElement('loadingSection', 'loading');
    this.cacheElement('fixedSaveButton', 'fixedSaveButton');
    
    this.setupMutationObservers();
  }

  /**
   * Cache a DOM element
   * @param {string} key - Cache key
   * @param {string} selector - Element selector (ID or class)
   */
  cacheElement(key, selector) {
    const element = selector.startsWith('.') 
      ? document.querySelector(selector)
      : document.getElementById(selector);
    
    if (element) {
      this.elements.set(key, element);
    } else {
      console.warn(`Element not found: ${selector}`);
    }
    
    return element;
  }

  /**
   * Get cached element
   * @param {string} key - Cache key
   * @returns {HTMLElement|null}
   */
  getElement(key) {
    return this.elements.get(key) || null;
  }

  /**
   * Get or find element by selector
   * @param {string} selector - CSS selector
   * @returns {HTMLElement|null}
   */
  findElement(selector) {
    return document.querySelector(selector);
  }

  /**
   * Get or find elements by selector
   * @param {string} selector - CSS selector
   * @returns {NodeList}
   */
  findElements(selector) {
    return document.querySelectorAll(selector);
  }

  /**
   * Setup mutation observers for dynamic content
   * @private
   */
  setupMutationObservers() {
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.type === 'childList') {
          // Re-cache elements when DOM structure changes
          this.refreshCache();
        }
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true
    });

    this.observers.set('main', observer);
  }

  /**
   * Refresh element cache
   */
  refreshCache() {
    // Re-cache key elements
    this.init();
  }

  /**
   * Clean up observers
   */
  destroy() {
    this.observers.forEach(observer => observer.disconnect());
    this.observers.clear();
    this.elements.clear();
  }
}

// Export for use in other modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = DashboardDOMManager;
} else {
  window.DashboardDOMManager = DashboardDOMManager;
}
