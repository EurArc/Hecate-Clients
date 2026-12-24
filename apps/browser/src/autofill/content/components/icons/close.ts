import { css } from "@emotion/css";
import { html } from "lit";

import { IconProps } from "../common-types";
import { buildIconColorRule, ruleNames, themes } from "../constants/styles";

export function Close({ ariaHidden = true, color, disabled, theme }: IconProps) {
  const shapeColor = disabled ? themes[theme].secondary["300"] : color || themes[theme].text.main;

  return html`
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="5.01 5.01 13.97 13.97"
      fill="none"
      aria-hidden="${ariaHidden}"
    >
      <path
        class=${css(buildIconColorRule(shapeColor, ruleNames.fill))}
        d="M5.73 5.04Q5.3 5.18 5.09 5.56Q5.01 5.71 5.01 6Q5.01 6.28 5.09 6.43Q5.16 6.57 7.87 9.28L10.58 12L7.87 14.71Q5.16 17.42 5.09 17.56Q5.01 17.71 5.01 17.97Q5.01 18.24 5.07 18.38Q5.13 18.52 5.3 18.69Q5.47 18.86 5.61 18.92Q5.76 18.98 6.02 18.98Q6.29 18.98 6.43 18.91Q6.57 18.84 9.29 16.12L12 13.41L14.71 16.12Q17.42 18.84 17.57 18.91Q17.71 18.98 17.97 18.98Q18.24 18.98 18.38 18.92Q18.53 18.86 18.69 18.69Q18.86 18.52 18.92 18.38Q18.98 18.24 18.98 17.97Q18.98 17.71 18.91 17.56Q18.84 17.42 16.13 14.71L13.41 12L16.13 9.28Q18.84 6.57 18.91 6.43Q18.98 6.28 18.98 6Q18.98 5.71 18.91 5.56Q18.74 5.28 18.43 5.11Q18.33 5.06 18.26 5.04Q18.19 5.01 18 5.01Q17.81 5.01 17.73 5.04Q17.66 5.06 17.54 5.11Q17.37 5.2 14.69 7.89L12 10.58L7.15 5.76Q6.62 5.25 6.43 5.11Q6.29 5.01 6.09 5.01H6.05Q5.81 5.01 5.73 5.04Z"
      />
    </svg>
  `;
}
