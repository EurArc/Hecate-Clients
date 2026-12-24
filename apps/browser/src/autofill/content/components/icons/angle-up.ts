import { css } from "@emotion/css";
import { html } from "lit";

import { IconProps } from "../common-types";
import { buildIconColorRule, ruleNames, themes } from "../constants/styles";

export function AngleUp({ ariaHidden = true, color, disabled, theme }: IconProps) {
  const shapeColor = disabled ? themes[theme].secondary["300"] : color || themes[theme].text.main;

  return html`
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="5.01 8.01 13.97 7.97"
      fill="none"
      aria-hidden="${ariaHidden}"
    >
      <path
        class=${css(buildIconColorRule(shapeColor, ruleNames.fill))}
        d="M11.73 8.04Q11.59 8.08 11.4 8.23Q11.16 8.44 10.49 9.12L8.28 11.3Q5.16 14.42 5.09 14.56Q5.01 14.71 5.01 14.97Q5.01 15.24 5.07 15.38Q5.13 15.52 5.3 15.69Q5.47 15.86 5.61 15.92Q5.76 15.98 6.02 15.98Q6.29 15.98 6.43 15.91Q6.57 15.84 9.29 13.12L12 10.41L14.71 13.12Q17.42 15.84 17.57 15.91Q17.71 15.98 17.97 15.98Q18.24 15.98 18.38 15.92Q18.53 15.86 18.69 15.69Q18.86 15.52 18.92 15.38Q18.98 15.24 18.98 14.97Q18.98 14.71 18.91 14.56Q18.84 14.42 15.72 11.3L13.25 8.85Q12.67 8.28 12.45 8.13Q12.29 8.01 12.12 8.01H12.05Q11.81 8.01 11.73 8.04Z"
      />
    </svg>
  `;
}
