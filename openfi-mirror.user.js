// ==UserScript==
// @name         OpenFi Full Mirror v2
// @namespace    http://tampermonkey.net/
// @version      2.0
// @description  Полная синхронизация действий на OpenFi с поддержкой React input (активация кнопки SUPPLY)
// @match        https://app.open-fi.xyz/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const channel = new BroadcastChannel("openfi-mirror");
    let isMaster = false;

    if (!sessionStorage.getItem("openfi-mirror-role")) {
        isMaster = true;
        sessionStorage.setItem("openfi-mirror-role", "master");
        console.log("[OpenFi Mirror] Я мастер!");
    } else {
        console.log("[OpenFi Mirror] Я слейв!");
    }

    // --- Helpers ---
    function getElementPath(el){
        if(!(el instanceof Element)) return;
        const path = [];
        while(el.nodeType === Node.ELEMENT_NODE){
            let selector = el.nodeName.toLowerCase();
            if(el.id){ selector += "#" + el.id; path.unshift(selector); break; }
            else{
                let sib = el, nth=1;
                while(sib = sib.previousElementSibling) nth++;
                selector += ":nth-child(" + nth + ")";
            }
            path.unshift(selector);
            el = el.parentNode;
        }
        return path.join(" > ");
    }

    function getElementByPath(path){
        try{ return document.querySelector(path); }catch{return null;}
    }

    function simulateClick(el){
        if(!el) return;
        ["pointerdown","mousedown","pointerup","mouseup","click"].forEach(type=>{
            el.dispatchEvent(new MouseEvent(type,{bubbles:true,cancelable:true,view:window}));
        });
    }

    function getReactHandler(el){
        for(const key in el){
            if(key.startsWith("__reactInternalInstance$") || key.startsWith("__reactFiber$")){
                return el[key];
            }
        }
        return null;
    }

    function triggerReactChange(el, value){
        if(!el) return;
        el.focus();
        const fiber = getReactHandler(el);
        if(fiber){
            const props = fiber.memoizedProps;
            if(props && props.onChange){
                el.value = value;
                props.onChange({ target: el, currentTarget: el, nativeEvent:{}, preventDefault(){}, stopPropagation(){} });
            } else {
                el.value = value;
                el.dispatchEvent(new Event("input", { bubbles: true }));
                el.dispatchEvent(new Event("change", { bubbles: true }));
            }
        } else {
            el.value = value;
            el.dispatchEvent(new Event("input", { bubbles: true }));
            el.dispatchEvent(new Event("change", { bubbles: true }));
        }
    }

    // --- Master listeners ---
    if(isMaster){
        document.addEventListener("click", e=>{
            const path = getElementPath(e.target);
            if(path) channel.postMessage({type:"click",path});
        }, true);

        document.addEventListener("input", e=>{
            const path=getElementPath(e.target);
            if(path) channel.postMessage({type:"input",path,value:e.target.value});
        }, true);

        document.addEventListener("change", e=>{
            const path=getElementPath(e.target);
            if(path) channel.postMessage({type:"change",path,value:e.target.value});
        }, true);
    }

    // --- Slave actions ---
    channel.onmessage = msg=>{
        if(isMaster) return;
        const {type,path,value} = msg.data;
        const el = getElementByPath(path);
        if(!el) return;

        if(type==="click") simulateClick(el);
        else if(type==="input" || type==="change") triggerReactChange(el,value);

        // --- дополнительно: включаем кнопку SUPPLY визуально ---
        if(type==="input" || type==="change"){
            const btn = document.querySelector('button.btn.w-full.mt-10');
            if(btn && btn.textContent.includes("Enter an amount") && value && parseFloat(value) > 0){
                btn.textContent = "Supply";
                btn.classList.remove("bg-gray-300");
                btn.classList.add("bg-blue-600","text-white");
            }
            if(btn && (!value || parseFloat(value) === 0)){
                btn.textContent = "Enter an amount";
                btn.classList.remove("bg-blue-600","text-white");
                btn.classList.add("bg-gray-300");
            }
        }
    };

    console.log("[OpenFi Mirror] Скрипт загружен!");
})();