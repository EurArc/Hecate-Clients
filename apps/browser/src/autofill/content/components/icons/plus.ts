import { css } from "@emotion/css";
import { html } from "lit";

import { IconProps } from "../common-types";
import { buildIconColorRule, resolveIconColor, ruleNames } from "../constants/styles";

export function Plus(props: IconProps) {
  const { ariaHidden = true } = props;
  const shapeColor = resolveIconColor(props);

  return html`
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="4 4.01 15.99 15.98"
      fill="none"
      aria-hidden="${ariaHidden}"
    >
      <path
        class=${css(buildIconColorRule(shapeColor, ruleNames.fill))}
        d="M11.83 4.03Q11.66 4.05 11.53 4.11Q11.4 4.17 11.27 4.33Q11.13 4.48 11.07 4.62Q11.01 4.75 11.01 5.18V11.01H4.73L4.58 11.08Q4.2 11.28 4.07 11.66Q3.93 12.04 4.08 12.4Q4.17 12.57 4.32 12.72Q4.46 12.86 4.61 12.92Q4.75 12.98 5.18 12.98H11.01V18.81Q11.01 19.24 11.07 19.39Q11.13 19.53 11.28 19.68Q11.42 19.82 11.6 19.9Q11.78 19.99 12 19.99Q12.21 19.99 12.39 19.9Q12.57 19.82 12.72 19.68Q12.86 19.53 12.92 19.39Q12.98 19.24 12.98 18.81V12.98H18.81Q19.25 12.98 19.39 12.92Q19.53 12.86 19.68 12.72Q19.82 12.57 19.91 12.39Q19.99 12.21 19.99 12Q19.99 11.78 19.92 11.59Q19.75 11.25 19.41 11.08L19.27 11.01H12.98V5.2Q12.98 4.75 12.93 4.65Q12.81 4.32 12.5 4.14Q12.19 3.96 11.83 4.03Z"
      />
    </svg>
  `;
}
