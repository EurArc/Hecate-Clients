import { css } from "@emotion/css";
import { html } from "lit";

import { IconProps } from "../common-types";
import { buildIconColorRule, ruleNames, themes } from "../constants/styles";

export function AngleDown({ ariaHidden = true, color, disabled, theme }: IconProps) {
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
        d="M5.73 8.04Q5.3 8.18 5.09 8.56Q5.01 8.71 5.01 9Q5.01 9.28 5.1 9.44Q5.18 9.6 8.29 12.7Q11.4 15.81 11.55 15.9Q11.71 15.98 12 15.98Q12.29 15.98 12.44 15.9Q12.6 15.81 15.71 12.7Q18.81 9.6 18.9 9.44Q18.98 9.28 18.98 9Q18.98 8.71 18.91 8.56Q18.74 8.28 18.43 8.11Q18.33 8.06 18.26 8.04Q18.19 8.01 18 8.01Q17.81 8.01 17.73 8.04Q17.66 8.06 17.54 8.11Q17.37 8.2 14.69 10.89L12 13.58L7.15 8.76Q6.62 8.25 6.43 8.11Q6.29 8.01 6.09 8.01H6.05Q5.81 8.01 5.73 8.04Z"
      />
    </svg>
  `;
}
