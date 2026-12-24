import { css, keyframes } from "@emotion/css";
import { html } from "lit";

import { IconProps } from "../common-types";
import { buildIconColorRule, ruleNames, themes, animations } from "../constants/styles";

export function Spinner({
  ariaHidden = true,
  color,
  disabled,
  theme,
  disableSpin = false,
}: IconProps & { disableSpin?: boolean }) {
  const shapeColor = disabled ? themes[theme].secondary["300"] : color || themes[theme].text.main;

  return html`
    <svg
      class=${disableSpin ? "" : animation}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="${ariaHidden}"
    >
      <path
        class=${css(buildIconColorRule(shapeColor, ruleNames.fill))}
        d="M11.09 2.04Q8.52 2.28 6.37 3.74Q4.22 5.2 3.07 7.51Q2.3 9.04 2.06 10.82Q2.01 11.11 2.01 12Q2.01 12.88 2.06 13.17Q2.35 15.26 3.36 17.01Q4.37 18.76 6.02 20.01Q7.05 20.8 8.34 21.3Q9.62 21.79 10.94 21.93Q11.35 21.98 12 21.98Q12.65 21.98 13.05 21.93Q14.97 21.72 16.67 20.83Q18.36 19.94 19.61 18.49Q20.85 17.04 21.48 15.19Q21.72 14.42 21.86 13.62Q22.01 12.81 21.98 12.14Q21.98 11.85 21.97 11.76Q21.96 11.66 21.91 11.56Q21.74 11.28 21.43 11.11Q21.33 11.06 21.26 11.04Q21.19 11.01 21 11.01Q20.81 11.01 20.73 11.04Q20.66 11.06 20.57 11.11Q20.25 11.28 20.12 11.54Q19.99 11.8 19.98 12.34Q19.97 12.88 19.82 13.6Q19.34 15.98 17.59 17.71Q15.67 19.6 12.86 19.94Q12.55 19.99 11.95 19.99Q11.35 19.99 11.01 19.94Q9.67 19.75 8.48 19.17Q7.29 18.6 6.36 17.66Q5.23 16.53 4.62 15.07Q4.01 13.6 4.01 12Q4.01 11.04 4.21 10.18Q4.41 9.33 4.82 8.47Q5.4 7.32 6.33 6.37Q7.27 5.42 8.47 4.82Q9.33 4.41 10.19 4.21Q11.04 4 12 4Q12.62 4 13.14 4.08Q13.65 4.15 14.28 4.34Q14.69 4.44 14.85 4.44Q15.21 4.39 15.48 4.14Q15.74 3.88 15.77 3.52Q15.79 3.26 15.68 3.02Q15.57 2.78 15.38 2.64Q15.12 2.47 14.37 2.29Q13.63 2.11 12.86 2.04Q12.57 2.01 11.97 2.01Q11.37 2.01 11.09 2.04Z"
      />
    </svg>
  `;
}

const animation = css`
  animation: ${keyframes(animations.spin)} 2s infinite linear;
`;
