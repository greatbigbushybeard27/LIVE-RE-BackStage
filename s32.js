
/* BV1 consolidated Crew Management workspace and navigation safeguards. */
(function(){
  'use strict';
  function director(){ return typeof isDirector==='function' && isDirector(); }
  /* removed: superseded renderCrewManagementPage */;
  window.openCrewManagementHub=function(){
    if(!director()){alert('Crew Management is restricted to Director accounts.');return;}
    if(typeof showPage==='function')showPage('crewManagement');
  };
})();
