import Swal from "sweetalert2";

const basePopupConfig = {
  borderRadius: "16px",
  padding: "24px 28px",
  background: "#ffffff",
  color: "#1f2937",
  boxShadow: "0 18px 45px rgba(0, 0, 0, 0.25)",
};

// තත්පර 5කින් auto close වෙන Round Alert ("OK" නොබලාත් නැති වෙලා යයි)
export const showRoundAlert = ({
  title = "දැනුම්දීමයි",
  text = "",
  icon = "info",
  confirmButtonText = "OK",
  confirmButtonColor = "#2980b9",
  timer = 2000,
  showConfirmButton = false,
}) => {
  return Swal.fire({
    title,
    text,
    icon,
    timer,
    timerProgressBar: true,
    showConfirmButton,
    confirmButtonText,
    confirmButtonColor,
    customClass: {
      popup: "pos-round-alert-popup",
      confirmButton: "pos-round-alert-btn",
    },
    ...basePopupConfig,
  });
};

// තහවුරු කිරීමේ Round Confirm Dialog (Delete / Clear Stock වැනි දේවල් සඳහා)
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
    customClass: {
      popup: "pos-round-alert-popup",
      confirmButton: "pos-round-alert-btn",
      cancelButton: "pos-round-alert-btn",
    },
    ...basePopupConfig,
  });

  return result.isConfirmed;
};