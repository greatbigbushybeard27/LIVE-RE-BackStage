
/* V71.57 Crew Management tile hub: navigation-only redesign, preserving existing actions. */
(function(){
 const style=document.createElement('style');
 style.textContent=`
 #crewManagement .v757-hub-intro{margin:0 0 14px;color:var(--muted,#aab0aa)}
 #crewManagement .v757-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
 #crewManagement .v757-tile{background:var(--card,#171b18);border:1px solid var(--line,#343a35);border-radius:12px;padding:15px;min-width:0;display:flex;flex-direction:column;gap:7px}
 #crewManagement .v757-tile .v757-icon{font-size:25px;line-height:1.2}
 #crewManagement .v757-tile h3{margin:0;font-size:16px}
 #crewManagement .v757-tile p{margin:0 0 5px;font-size:12px;line-height:1.45;color:var(--muted,#aab0aa);flex:1}
 #crewManagement .v757-tile button{width:100%;margin-top:3px}
 #crewManagement .v757-section-label{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted,#aab0aa);margin:18px 0 9px}
 #modalBody .v757-hub-tiles,#modalContent .v757-hub-tiles,.modal-content .v757-hub-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:14px}
 #modalBody .v757-hub-tile,#modalContent .v757-hub-tile,.modal-content .v757-hub-tile{background:var(--card,#171b18);border:1px solid var(--line,#343a35);border-radius:11px;padding:13px;min-width:0}
 .v757-hub-tile h3{font-size:15px;margin:0 0 6px}.v757-hub-tile p{font-size:12px;color:var(--muted,#aab0aa);margin:0 0 10px;line-height:1.4}.v757-hub-tile button{width:100%}
 @media(max-width:480px){#crewManagement .v757-tiles{grid-template-columns:1fr}#modalBody .v757-hub-tiles,#modalContent .v757-hub-tiles,.modal-content .v757-hub-tiles{grid-template-columns:1fr}}
 `;
 document.head.appendChild(style);
 /* removed: superseded renderCrewManagementPage */;
 /* removed: superseded openCrewManagementHub */;
})();

