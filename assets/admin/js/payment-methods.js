/* ===================================================
   EARNDAILYX PAYMENT METHODS
=================================================== */

const paymentMethods = {

  items: [],


  /* =================================================
     LOAD
  ================================================= */

  async load() {

    const data =
      await api(
        "/api/admin/payment-methods"
      );

    this.items =
      data.methods || [];

    this.render();

  },


  /* =================================================
     RENDER
  ================================================= */

  render() {

    const body =
      document.getElementById(
        "paymentMethodsBody"
      );

    if (!body) return;


    if (!this.items.length) {

      body.innerHTML = `
        <tr>

          <td
            colspan="7"
            class="empty"
          >
            No payment methods added yet.
          </td>

        </tr>
      `;

      return;

    }


    body.innerHTML =
      this.items.map(
        method => {

          const active =
            Number(method.active) === 1;


          return `
            <tr>

              <td>
                #${escapeHtml(method.id)}
              </td>


              <td>

                <strong>
                  ${escapeHtml(
                    method.name
                  )}
                </strong>

              </td>


              <td>
                ${escapeHtml(
                  method.type
                )}
              </td>


              <td>

                ${escapeHtml(
                  method.account_number ||
                  "-"
                )}

              </td>


              <td>

                <span class="badge ${
                  active
                    ? "active-badge"
                    : "inactive-badge"
                }">

                  ${
                    active
                      ? "Active"
                      : "Inactive"
                  }

                </span>

              </td>


              <td>

                ${Number(
                  method.display_order || 0
                )}

              </td>


              <td>

                <button
                  class="small-btn"
                  type="button"
                  onclick="paymentMethods.edit(${Number(method.id)})"
                >
                  Edit
                </button>


                <button
                  class="small-btn danger"
                  type="button"
                  onclick="paymentMethods.remove(${Number(method.id)})"
                >
                  Delete
                </button>

              </td>

            </tr>
          `;

        }
      ).join("");

  },


  /* =================================================
     OPEN CREATE
  ================================================= */

  openCreate() {

    const form =
      document.getElementById(
        "paymentMethodForm"
      );

    if (!form) return;


    form.reset();

    form.dataset.id = "";


    const title =
      document.getElementById(
        "paymentMethodTitle"
      );

    if (title) {

      title.textContent =
        "Add Payment Method";

    }


    const active =
      document.getElementById(
        "paymentMethodActive"
      );

    if (active) {

      active.value = "1";

    }


    const order =
      document.getElementById(
        "paymentMethodOrder"
      );

    if (order) {

      order.value = "0";

    }


    this.updateFieldVisibility();


    const modal =
      document.getElementById(
        "paymentMethodModal"
      );

    if (modal) {

      modal.classList.add(
        "show"
      );

    }

  },


  /* =================================================
     EDIT
  ================================================= */

  edit(id) {

    const method =
      this.items.find(
        item =>
          Number(item.id) ===
          Number(id)
      );


    if (!method) {

      alert(
        "Payment method not found."
      );

      return;

    }


    const form =
      document.getElementById(
        "paymentMethodForm"
      );

    if (!form) return;


    form.dataset.id =
      String(method.id);


    const title =
      document.getElementById(
        "paymentMethodTitle"
      );

    if (title) {

      title.textContent =
        "Edit Payment Method";

    }


    const name =
      document.getElementById(
        "paymentMethodName"
      );

    if (name) {

      name.value =
        method.name || "";

    }


    const type =
      document.getElementById(
        "paymentMethodType"
      );

    if (type) {

      type.value =
        method.type || "other";

    }


    const accountName =
      document.getElementById(
        "paymentAccountName"
      );

    if (accountName) {

      accountName.value =
        method.account_name || "";

    }


    const accountNumber =
      document.getElementById(
        "paymentAccountNumber"
      );

    if (accountNumber) {

      accountNumber.value =
        method.account_number || "";

    }


    const bankName =
      document.getElementById(
        "paymentBankName"
      );

    if (bankName) {

      bankName.value =
        method.bank_name || "";

    }


    const branchName =
      document.getElementById(
        "paymentBranchName"
      );

    if (branchName) {

      branchName.value =
        method.branch_name || "";

    }


    const routingNumber =
      document.getElementById(
        "paymentRoutingNumber"
      );

    if (routingNumber) {

      routingNumber.value =
        method.routing_number || "";

    }


    const qrImage =
      document.getElementById(
        "paymentQrImage"
      );

    if (qrImage) {

      qrImage.value =
        method.qr_image || "";

    }


    const instructions =
      document.getElementById(
        "paymentInstructions"
      );

    if (instructions) {

      instructions.value =
        method.instructions || "";

    }


    const active =
      document.getElementById(
        "paymentMethodActive"
      );

    if (active) {

      active.value =
        Number(method.active) === 1
          ? "1"
          : "0";

    }


    const order =
      document.getElementById(
        "paymentMethodOrder"
      );

    if (order) {

      order.value =
        method.display_order ?? 0;

    }


    this.updateFieldVisibility();


    const modal =
      document.getElementById(
        "paymentMethodModal"
      );

    if (modal) {

      modal.classList.add(
        "show"
      );

    }

  },


  /* =================================================
     CLOSE
  ================================================= */

  close() {

    const modal =
      document.getElementById(
        "paymentMethodModal"
      );

    if (modal) {

      modal.classList.remove(
        "show"
      );

    }

  },


  /* =================================================
     FIELD VISIBILITY
  ================================================= */

  updateFieldVisibility() {

    const typeElement =
      document.getElementById(
        "paymentMethodType"
      );

    if (!typeElement) return;


    const type =
      typeElement.value;


    const bankFields = [

      document.getElementById(
        "paymentBankFields"
      ),

      document.getElementById(
        "paymentBankFields2"
      ),

      document.getElementById(
        "paymentBankFields3"
      )

    ];


    const qrField =
      document.getElementById(
        "paymentQrField"
      );


    bankFields.forEach(
      field => {

        if (!field) return;

        field.style.display =
          type === "bank"
            ? ""
            : "none";

      }
    );


    if (qrField) {

      qrField.style.display =
        type === "qr"
          ? ""
          : "none";

    }

  },


  /* =================================================
     SAVE
  ================================================= */

  async save(event) {

    event.preventDefault();


    const form =
      document.getElementById(
        "paymentMethodForm"
      );

    if (!form) return;


    const id =
      form.dataset.id;


    const name =
      document.getElementById(
        "paymentMethodName"
      ).value.trim();


    const type =
      document.getElementById(
        "paymentMethodType"
      ).value;


    const accountName =
      document.getElementById(
        "paymentAccountName"
      ).value.trim();


    const accountNumber =
      document.getElementById(
        "paymentAccountNumber"
      ).value.trim();


    const bankName =
      document.getElementById(
        "paymentBankName"
      ).value.trim();


    const branchName =
      document.getElementById(
        "paymentBranchName"
      ).value.trim();


    const routingNumber =
      document.getElementById(
        "paymentRoutingNumber"
      ).value.trim();


    const qrImage =
      document.getElementById(
        "paymentQrImage"
      ).value.trim();


    const instructions =
      document.getElementById(
        "paymentInstructions"
      ).value.trim();


    const active =
      Number(
        document.getElementById(
          "paymentMethodActive"
        ).value
      );


    const displayOrder =
      Number(
        document.getElementById(
          "paymentMethodOrder"
        ).value || 0
      );


    if (!name) {

      alert(
        "Payment method name is required."
      );

      return;

    }


    if (
      !Number.isInteger(
        displayOrder
      ) ||
      displayOrder < 0
    ) {

      alert(
        "Display order must be 0 or greater."
      );

      return;

    }


    const button =
      document.getElementById(
        "savePaymentMethodBtn"
      );


    if (button) {

      button.disabled = true;

      button.textContent =
        "Saving...";

    }


    try {

      const payload = {

        name,

        type,

        account_name:
          accountName,

        account_number:
          accountNumber,

        bank_name:
          bankName,

        branch_name:
          branchName,

        routing_number:
          routingNumber,

        qr_image:
          qrImage,

        instructions,

        active,

        display_order:
          displayOrder

      };


      if (id) {

        await api(
          `/api/admin/payment-methods/${id}`,
          {
            method: "POST",

            body:
              JSON.stringify(
                payload
              )

          }
        );

      } else {

        await api(
          "/api/admin/payment-methods",
          {
            method: "POST",

            body:
              JSON.stringify(
                payload
              )

          }
        );

      }


      this.close();


      await this.load();


      alert(
        id
          ? "Payment method updated successfully."
          : "Payment method added successfully."
      );

    }


    catch (error) {

      alert(
        error.message ||
        "Failed to save payment method."
      );

    }


    finally {

      if (button) {

        button.disabled = false;

        button.textContent =
          "Save Payment Method";

      }

    }

  },


  /* =================================================
     DELETE
  ================================================= */

  async remove(id) {

    const method =
      this.items.find(
        item =>
          Number(item.id) ===
          Number(id)
      );


    if (!method) return;


    const confirmed =
      confirm(
        `Delete "${method.name}" payment method?`
      );


    if (!confirmed) return;


    try {

      await api(
        `/api/admin/payment-methods/${id}`,
        {
          method: "DELETE"
        }
      );


      await this.load();


      alert(
        "Payment method deleted successfully."
      );

    }


    catch (error) {

      alert(
        error.message ||
        "Failed to delete payment method."
      );

    }

  }

};
