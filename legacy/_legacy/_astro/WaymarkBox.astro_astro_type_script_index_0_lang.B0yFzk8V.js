class i extends HTMLElement{static get observedAttributes(){return["href","disabled","filename"]}constructor(){super(),this.attachShadow({mode:"open"}),this.handleDocumentClick=this.handleDocumentClick.bind(this),this.handleClick=this.handleClick.bind(this)}#t=!1;get disabled(){return this.hasAttribute("disabled")&&this.getAttribute("disabled")!=="false"}connectedCallback(){this.#e(),this.#i(),this.addEventListener("click",this.handleClick)}disconnectedCallback(){document.removeEventListener("click",this.handleDocumentClick),this.removeEventListener("click",this.handleClick)}attributeChangedCallback(t){t==="disabled"&&this.#e()}handleClick(t){const o=!!t.composedPath().find(e=>e.classList?.contains("confirm-dialog"));!this.disabled&&!this.#t&&!o&&this.#n()}handleDocumentClick(t){t.composedPath().includes(this)||this.#o()}#n(){this.#t||this.disabled||(this.#t=!0,this.#e(),setTimeout(()=>{document.addEventListener("click",this.handleDocumentClick)}))}#o(){this.#t&&(this.#t=!1,document.removeEventListener("click",this.handleDocumentClick),this.#e())}#s(){const t=this.getAttribute("href"),o=this.getAttribute("filename")||"UISAVE.DAT";if(t){const e=document.createElement("a");e.href=t,e.download=o,document.body.appendChild(e),e.click(),document.body.removeChild(e)}this.#o()}#i(){const t=this.shadowRoot?.querySelector(".confirm-btn-yes");t&&t.addEventListener("click",()=>this.#s());const o=this.shadowRoot?.querySelector(".confirm-btn-no");o&&o.addEventListener("click",()=>this.#o())}#e(){const t=Array.from(this.classList).join(" ");this.shadowRoot&&(this.shadowRoot.innerHTML=`
        <style>
          :host {
            display: inline-flex;
            position: relative;
            cursor: pointer;
          }

          .container {
            position: relative;
            width: 100%;
          }

          .download-area {
            display: block;
            width: 100%;
            height: 100%;
          }

          .confirm-dialog {
            position: absolute;
            left: 0;
            top: calc(100% + 10px);
            background: white;
            min-width: 240px;
            border-radius: 0.5rem;
            box-shadow: 0 10px 25px rgba(0, 0, 0, 0.15);
            padding: 1em;
            z-index: 40;
            border: 1px solid #e5e7eb;
            animation: fadeInDown 0.2s ease-out;
            cursor: default;
          }

          .confirm-message {
            color: #4b5563;
            font-size: 0.875rem;
            text-align: center;
            margin-bottom: 1rem;
          }

          .confirm-buttons {
            display: flex;
            gap: 0.75rem;
          }

          .confirm-btn {
            flex: 1;
            margin: 0 auto;
            padding: 0.25em;
            max-width: 80px;
            border-radius: 0.375rem;
            font-size: 0.875rem;
            font-weight: 500;
            cursor: pointer;
            border: 1px solid transparent;
            transition: all 0.15s ease;
          }

          .confirm-btn-yes {
            background-color: #8b5cf6;
            color: white;
          }

          .confirm-btn-yes:hover {
            background-color: #7e22ce;
          }

          .confirm-btn-no {
            background-color: white;
            color: #4b5563;
            border: 1px solid #e5e7eb;
          }

          .confirm-btn-no:hover {
            background-color: #f9fafb;
          }

          @keyframes fadeInDown {
            from {
              opacity: 0;
              transform: translateY(-10px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }

          :host-context(.dark) .confirm-dialog {
            background: #1f2937;
            border-color: #374151;
          }

          :host-context(.dark) .confirm-message {
            color: #e5e7eb;
          }

          :host-context(.dark) .confirm-btn-no {
            background-color: #374151;
            color: #f3f4f6;
            border-color: #4b5563;
          }

          :host-context(.dark) .confirm-btn-no:hover {
            background-color: #4b5563;
          }
        </style>

        <div class="container ${t}">
          <div class="download-area">
            <slot></slot>
          </div>

          ${this.#t?`
            <div class="confirm-dialog">
              <p class="confirm-message">是否已仔细阅读使用说明？</p>
              <div class="confirm-buttons">
                <button class="confirm-btn confirm-btn-yes">是</button>
                <button class="confirm-btn confirm-btn-no">否</button>
              </div>
            </div>
          `:""}
        </div>
      `,this.#i())}}customElements.define("waymark-download-button",i);
