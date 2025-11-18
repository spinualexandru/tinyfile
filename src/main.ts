import './style.css'
import Logo from '/logo.png'
import {FileManager} from "./file-manager.ts";
import { Encryptor } from "./encryptor.ts";

const acceptedFileTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/svg+xml', 'image/webp', 'image/avif'];

const encryptionTypes = Encryptor.getEncryptionTypes();
const encryptionOptions = encryptionTypes.map(type =>
    `<option value="${type.value}">${type.label} - ${type.speed}</option>`
).join('');

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <div>
    <a href="https://alexspinu.eu" target="_blank">
      <img src="${Logo}" class="logo" alt="logo" />
    </a>
    <h1 class="logo-text">tinyfile</h1>
    <p>Free file compressor and encryptor, all in the browser.</p>

    <div class="mode-selector">
      <label>
        <input type="radio" name="mode" value="compress" checked />
        <span>Compress Only</span>
      </label>
      <label>
        <input type="radio" name="mode" value="encrypt" />
        <span>Encrypt</span>
      </label>
      <label>
        <input type="radio" name="mode" value="decrypt" />
        <span>Decrypt</span>
      </label>
    </div>

    <div class="encryption-options" style="display: none;">
      <div class="form-group">
        <label for="password">Password:</label>
        <input type="password" id="password" placeholder="Enter encryption password" />
      </div>
      <div class="form-group">
        <label for="encryption-type">Encryption Algorithm:</label>
        <select id="encryption-type">
          ${encryptionOptions}
        </select>
        <small class="help-text">Sorted from Slower to Faster encryption speed</small>
      </div>
    </div>

    <div class="file-picker">
        <input type="file" accept="${acceptedFileTypes}" id="file" />
        <label for="file">Choose a file</label>
    </div>

    <div class="card">
      <button class="button submit" type="button">Submit</button>
      <button class="button download" type="button"><span class="material-symbols-outlined">
download
</span>Download</button>
    </div>
    <div class="output-message"></div>
  </div>
`

const fileManager = new FileManager(document.querySelector<HTMLDivElement>('.file-picker')!);
fileManager.setup();
