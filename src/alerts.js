import Swal from "sweetalert2";

const basePopupConfig = {
  padding: "24px 28px",
  background: "#ffffff",
  color: "#1f2937",
};

const DEFAULT_TITLES = {
  success: "සාර්ථකයි",
  warning: "අවවාදයයි",
  error: "දෝෂයකි",
  info: "දැනුම්දීමයි",
};

export const showRoundAlert = (arg1, arg2, arg3) => {
  let options = {};

  if (arg1 && typeof arg1 === "object" && !Array.isArray(arg1)) {
    options = { ...arg1 };
  } else {
    const validIcons = ["success", "warning", "error", "info", "question"];
    const firstIsIcon = typeof arg1 === "string" && validIcons.includes(arg1);

    if (firstIsIcon) {
      options.icon = arg1;
      options.text = arg2 ?? "";
      if (arg3) options.title = arg3;
    } else {
      options.text = arg1 ?? "";
      if (typeof arg2 === "string" && validIcons.includes(arg2)) {
        options.icon = arg2;
      } else if (typeof arg2 === "string") {
        options.title = arg2;
      }
    }
  }

  const icon = options.icon || "info";
  const {
    title = DEFAULT_TITLES[icon] || "දැනුම්දීමයි",
    text = "",
    confirmButtonText = "OK",
    confirmButtonColor = "#2980b9",
    timer = 2000,
    showConfirmButton = false,
    ...rest
  } = options;

  return Swal.fire({
    title,
    text,
    icon,
    timer,
    timerProgressBar: true,
    showConfirmButton,
    confirmButtonText,
    confirmButtonColor,
    ...basePopupConfig,
    ...rest,
    customClass: {
      popup: "pos-round-alert-popup",
      confirmButton: "pos-round-alert-btn",
      ...(rest.customClass || {}),
    },
  });
};

export const showRoundConfirm = async ({
  title = "තහවුරු කරන්න",
  text = "ඔබට මෙය සිදු කිරීමට අවශ්‍යම ද?",
  icon = "warning",
  confirmButtonText = "ඔව්, තහවුරු කරන්න",
  cancelButtonText = "අවලංගු කරන්න",
  confirmButtonColor = "#e74c3c",
  cancelButtonColor = "#7f8c8d",
}) => {
  const result = await Swal.fire({
    title,
    text,
    icon,
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText,
    confirmButtonColor,
    cancelButtonColor,
    reverseButtons: true,
    ...basePopupConfig,
    customClass: {
      popup: "pos-round-alert-popup",
      confirmButton: "pos-round-alert-btn",
      cancelButton: "pos-round-alert-btn",
    },
  });

  return result.isConfirmed;
};