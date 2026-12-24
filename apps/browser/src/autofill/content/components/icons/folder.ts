import { css } from "@emotion/css";
import { html } from "lit";

import { IconProps } from "../common-types";
import { buildIconColorRule, ruleNames, themes } from "../constants/styles";

export function Folder({ ariaHidden = true, color, disabled, theme }: IconProps) {
  const shapeColor = disabled ? themes[theme].secondary["300"] : color || themes[theme].text.main;

  return html`
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0.98 2.01 22.02 18.98"
      fill="none"
      aria-hidden="${ariaHidden}"
    >
      <path
        class=${css(buildIconColorRule(shapeColor, ruleNames.fill))}
        d="M3.38 2.06Q2.57 2.23 1.95 2.82Q1.34 3.4 1.1 4.2Q1.03 4.44 1.03 4.8Q1.01 5.25 0.98 6.74L1.01 17.42Q1.03 18.48 1.05 18.62Q1.29 19.56 1.94 20.17Q2.59 20.78 3.5 20.95Q3.79 21 12 21Q20.21 21 20.49 20.95Q21.41 20.78 22.07 20.17Q22.73 19.56 22.94 18.62Q22.97 18.48 22.99 17.64V13.2Q23.01 7.99 22.99 7.7Q22.87 6.84 22.39 6.19Q21.77 5.37 20.73 5.08L20.49 5.01L11.85 4.99L11.69 4.92Q11.49 4.82 11.4 4.72Q11.3 4.63 10.82 3.91Q10.44 3.36 10.22 3.09Q10.01 2.83 9.79 2.66Q9.6 2.52 9.33 2.36Q9.07 2.2 8.88 2.16Q8.52 2.04 8.15 2.02Q7.77 2.01 5.95 2.01H3.96Q3.55 2.04 3.38 2.06ZM8.33 4.08Q8.52 4.17 8.63 4.29Q8.73 4.41 9.2 5.11Q9.67 5.8 9.96 6.09Q10.53 6.67 11.33 6.91L11.57 6.98H15.89Q20.21 7 20.3 7.04Q20.4 7.08 20.54 7.17Q20.69 7.27 20.76 7.34Q20.83 7.41 20.9 7.58L20.97 7.75V18.26L20.9 18.43Q20.71 18.79 20.35 18.93L20.18 18.98H3.81L3.65 18.93Q3.29 18.79 3.09 18.43L3.02 18.26V4.75L3.09 4.58Q3.19 4.36 3.38 4.21Q3.57 4.05 3.81 4.03Q3.98 4 6.05 4H8.13Z"
      />
    </svg>
  `;
}
