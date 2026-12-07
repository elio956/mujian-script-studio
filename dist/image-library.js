(() => {
  "use strict";

  function makeButton(className, text, label) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.textContent = text;
    if (label) {
      button.setAttribute("aria-label", label);
      button.title = label;
    }
    return button;
  }

  function create(gallery, { onDelete, onRename, onMove, onFullscreen }) {
    let openCard;
    let renamingAsset;
    let draggedCard;
    let dropCard;

    const assetFor = (card) => ({ id: card.dataset.imageId, category: card.dataset.imageCategory });
    const cards = (category) => [...gallery.querySelectorAll(".image-library-card")]
      .filter((card) => card.dataset.imageCategory === category);
    const focusTile = ({ id, category }) => cards(category).find((card) => card.dataset.imageId === id)
      ?.querySelector(".asset-tile, .wallpaper-tile, .avatar-option")?.focus({ preventScroll: true });

    const menu = document.createElement("div");
    menu.className = "image-library-menu";
    menu.hidden = true;
    menu.tabIndex = -1;
    menu.setAttribute("role", "menu");
    menu.setAttribute("aria-label", "素材选项");
    const renameAction = makeButton("", "重命名");
    const fullscreenAction = makeButton("", "在播放头处添加全屏图片");
    const earlierAction = makeButton("", "前移");
    const laterAction = makeButton("", "后移");
    renameAction.dataset.action = "rename";
    for (const item of [renameAction, fullscreenAction, earlierAction, laterAction]) {
      item.setAttribute("role", "menuitem");
      item.tabIndex = -1;
      menu.append(item);
    }

    const dialog = document.createElement("dialog");
    dialog.className = "image-library-rename-dialog";
    dialog.setAttribute("aria-labelledby", "image-library-rename-title");
    dialog.innerHTML = `
      <form>
        <h2 id="image-library-rename-title">重命名素材</h2>
        <label for="image-library-name">素材名称</label>
        <input id="image-library-name" name="name" type="text" maxlength="90" required>
        <div class="image-library-rename-actions">
          <button type="button" class="button button-light">取消</button>
          <button type="submit" class="button button-solid">保存</button>
        </div>
      </form>
    `;
    const form = dialog.querySelector("form");
    const nameInput = form.elements.namedItem("name");
    document.body.append(menu, dialog);

    function closeMenu(restoreFocus = false) {
      const card = openCard;
      if (!card) return;
      openCard = undefined;
      menu.hidden = true;
      card.querySelector(".image-library-more").setAttribute("aria-expanded", "false");
      if (restoreFocus) focusTile(assetFor(card));
    }

    function openMenu(card, x, y) {
      closeMenu();
      const categoryCards = cards(card.dataset.imageCategory);
      const index = categoryCards.indexOf(card);
      earlierAction.disabled = index === 0;
      laterAction.disabled = index === categoryCards.length - 1;
      renameAction.hidden = !card.hasAttribute("data-rename");
      fullscreenAction.hidden = !onFullscreen || card.dataset.imageCategory !== "images";
      openCard = card;
      card.querySelector(".image-library-more").setAttribute("aria-expanded", "true");
      menu.hidden = false;
      menu.style.left = `${Math.max(6, Math.min(x, window.innerWidth - menu.offsetWidth - 6))}px`;
      menu.style.top = `${Math.max(6, Math.min(y, window.innerHeight - menu.offsetHeight - 6))}px`;
      (menu.querySelector("button:not([hidden]):not(:disabled)") ?? menu).focus({ preventScroll: true });
    }

    fullscreenAction.addEventListener("click", () => {
      const card = openCard;
      closeMenu(true);
      if (card && gallery.contains(card)) onFullscreen?.(card.dataset.imageId);
    });

    renameAction.addEventListener("click", () => {
      const card = openCard;
      if (!card || !gallery.contains(card)) {
        closeMenu();
        return;
      }
      renamingAsset = assetFor(card);
      nameInput.value = card.querySelector(".asset-label").textContent;
      nameInput.setCustomValidity("");
      closeMenu();
      dialog.showModal();
      nameInput.select();
    });

    function finishRename() {
      const asset = renamingAsset;
      renamingAsset = undefined;
      dialog.close();
      return asset;
    }
    form.querySelector(".button-light").addEventListener("click", () => focusTile(finishRename()));
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      focusTile(finishRename());
    });
    nameInput.addEventListener("input", () => nameInput.setCustomValidity(""));
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = nameInput.value.trim();
      if (!name) {
        nameInput.setCustomValidity("请输入素材名称。");
        nameInput.reportValidity();
        return;
      }
      const asset = finishRename();
      onRename(asset.id, name, asset.category);
      focusTile(asset);
    });

    function moveFromMenu(offset, placement) {
      const card = openCard;
      if (!card) return;
      const asset = assetFor(card);
      const categoryCards = cards(asset.category);
      const index = categoryCards.indexOf(card);
      const target = index < 0 ? undefined : categoryCards[index + offset];
      closeMenu();
      if (!target) return;
      onMove(asset.id, target.dataset.imageId, placement, asset.category);
      focusTile(asset);
    }
    earlierAction.addEventListener("click", () => moveFromMenu(-1, "before"));
    laterAction.addEventListener("click", () => moveFromMenu(1, "after"));
    menu.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
        return;
      }
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const items = [...menu.querySelectorAll("button:not([hidden]):not(:disabled)")];
      if (!items.length) return;
      const current = items.indexOf(document.activeElement);
      const offset = event.key === "ArrowDown" ? 1 : -1;
      const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1
        : (current + offset + items.length) % items.length;
      items[next].focus({ preventScroll: true });
    });
    document.addEventListener("pointerdown", (event) => {
      if (openCard && !menu.contains(event.target) && !openCard.contains(event.target)) closeMenu();
    });
    document.addEventListener("focusin", (event) => {
      if (openCard && !menu.contains(event.target) && !openCard.contains(event.target)) closeMenu();
    });
    window.addEventListener("scroll", () => closeMenu(), true);
    window.addEventListener("resize", () => closeMenu());

    function showDrop(card, placement) {
      if (dropCard && dropCard !== card) delete dropCard.dataset.imageDrop;
      dropCard = card;
      if (dropCard) dropCard.dataset.imageDrop = placement;
    }

    function clearDrag() {
      showDrop();
      draggedCard?.classList.remove("is-dragging");
      draggedCard = undefined;
    }

    function dropTarget(event) {
      if (!draggedCard || !gallery.contains(draggedCard)) return;
      const card = event.target.closest(".image-library-card");
      if (!card || card === draggedCard || card.parentElement !== draggedCard.parentElement ||
          card.dataset.imageCategory !== draggedCard.dataset.imageCategory) return;
      const bounds = card.getBoundingClientRect();
      return { card, placement: event.clientX < bounds.left + bounds.width / 2 ? "before" : "after" };
    }

    gallery.addEventListener("dragover", (event) => {
      const target = dropTarget(event);
      showDrop(target?.card, target?.placement);
      if (!target || !event.dataTransfer) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
    });
    gallery.addEventListener("dragleave", (event) => {
      if (!(event.relatedTarget instanceof Node) || !gallery.contains(event.relatedTarget)) showDrop();
    });
    gallery.addEventListener("drop", (event) => {
      const target = dropTarget(event);
      if (!target) return;
      event.preventDefault();
      const asset = assetFor(draggedCard);
      clearDrag();
      onMove(asset.id, target.card.dataset.imageId, target.placement, asset.category);
      focusTile(asset);
    });

    new MutationObserver(() => {
      if (openCard && !gallery.contains(openCard)) closeMenu();
      if (draggedCard && !gallery.contains(draggedCard)) clearDrag();
      else if (dropCard && !gallery.contains(dropCard)) showDrop();
    }).observe(gallery, { childList: true, subtree: true });

    function createCard(image, tile, category = "images", { rename = true } = {}) {
      const card = document.createElement("div");
      card.className = "image-library-card";
      card.dataset.imageId = image.id;
      card.dataset.imageCategory = category;
      card.toggleAttribute("data-rename", rename);
      const remove = makeButton("image-library-delete", "×", `删除${image.name}`);
      const more = makeButton("image-library-more", "⋯", `${image.name}的选项`);
      more.setAttribute("aria-haspopup", "menu");
      more.setAttribute("aria-expanded", "false");
      remove.addEventListener("click", () => {
        closeMenu();
        const index = cards(category).indexOf(card);
        onDelete(image.id, category);
        if (!card.isConnected) {
          const remaining = cards(category);
          const next = remaining[Math.min(index, remaining.length - 1)];
          if (next) focusTile(assetFor(next));
        }
      });
      more.addEventListener("click", () => {
        if (openCard === card) {
          closeMenu();
          return;
        }
        const bounds = more.getBoundingClientRect();
        openMenu(card, bounds.left, bounds.bottom + 4);
      });
      card.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        openMenu(card, event.clientX, event.clientY);
      });
      card.addEventListener("keydown", (event) => {
        if (event.key !== "ContextMenu" && !(event.shiftKey && event.key === "F10")) return;
        event.preventDefault();
        const bounds = card.getBoundingClientRect();
        openMenu(card, bounds.left, bounds.top);
      });
      tile.draggable = true;
      const thumbnail = tile.querySelector("img");
      if (thumbnail) thumbnail.draggable = false;
      tile.addEventListener("dragstart", (event) => {
        if (!event.dataTransfer) return;
        closeMenu();
        draggedCard = card;
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("application/x-mujian-image", image.id);
        card.classList.add("is-dragging");
      });
      tile.addEventListener("dragend", clearDrag);
      card.append(tile, remove, more);
      return card;
    }

    return { createCard };
  }

  window.MujianImageLibrary = { create };
})();
