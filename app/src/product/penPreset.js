export function createPenPreset(){
  let presetSelect;
        presetSelect=document.createElement("select");
        presetSelect.className="pf-pen-preset-select";
        presetSelect.dataset.uiLabel="Highlight drawing tool";
        presetSelect.dataset.uiTitle="Choose a shape, then drag on the map";
        for(const [value,label] of [["pen","Pen Tool"],["rectangle","Rectangle (4 sides)"],["triangle","Triangle (3 sides)"],["pentagon","Pentagon (5 sides)"],["hexagon","Hexagon (6 sides)"],["octagon","Octagon (8 sides)"]]) {
          const option=document.createElement("option"); option.value=value; option.dataset.uiText=label; presetSelect.appendChild(option);
        }
  return presetSelect;
}
