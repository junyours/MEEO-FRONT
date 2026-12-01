import React, { useCallback, useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import {
  Alert,
  AutoComplete,
  Button,
  Card,
  DatePicker,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Select,
  Space,
  Spin,
  Statistic,
  Table,
  Tooltip,
  Typography,
  message,
} from "antd";
import {
  CalendarOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  FileTextOutlined,
  HistoryOutlined,
  PlusOutlined,
  ReloadOutlined,
  SearchOutlined,
  ShopOutlined,
  UserOutlined,
  WalletOutlined,
} from "@ant-design/icons";
import api from "../Api";
import "./StaffWharfPayments.css";

const { Text, Title } = Typography;
const { TextArea } = Input;

const formatCurrency = (amount) => new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
}).format(Number(amount) || 0);

const StaffWharfPayments = () => {
  const [payments, setPayments] = useState([]);
  const [paymentTypes, setPaymentTypes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [searchText, setSearchText] = useState("");
  const [paymentTypeFilter, setPaymentTypeFilter] = useState("all");
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [selectedPayerKey, setSelectedPayerKey] = useState(null);
  const [detailsDateRange, setDetailsDateRange] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);
  const [payerSuggestions, setPayerSuggestions] = useState([]);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const [suggestionsError, setSuggestionsError] = useState("");
  const [activePaymentTypeField, setActivePaymentTypeField] = useState(null);
  const [form] = Form.useForm();

  const payerName = Form.useWatch("payer_name", form) || "";
  const paymentItems = Form.useWatch("items", form) || [];
  const selectedPaymentType = paymentItems[0]?.payment_type || "";

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/staff/wharf-payments");
      if (!Array.isArray(data?.payments) || !Array.isArray(data?.payment_types)) {
        throw new Error("The wharf payments endpoint returned an unexpected response.");
      }
      setPayments(data.payments);
      setPaymentTypes(data.payment_types);
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || "Unable to load wharf payments.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  useEffect(() => {
    const query = payerName.trim();
    if (!modalOpen || !query) {
      setPayerSuggestions([]);
      setSuggestionsError("");
      setSuggestionsLoading(false);
      return undefined;
    }

    let active = true;
    const timer = setTimeout(async () => {
      setSuggestionsLoading(true);
      setSuggestionsError("");
      try {
        const { data } = await api.get("/staff/wharf-payments/suggestions", {
          params: {
            query,
            payment_type: selectedPaymentType || undefined,
          },
        });
        if (active) {
          setPayerSuggestions(Array.isArray(data?.suggestions) ? data.suggestions : []);
        }
      } catch (requestError) {
        if (active) {
          setSuggestionsError(requestError.response?.data?.message || "Previous payer names could not be loaded.");
          setPayerSuggestions([]);
        }
      } finally {
        if (active) setSuggestionsLoading(false);
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [modalOpen, payerName, selectedPaymentType]);

  const payerGroups = useMemo(() => {
    const groups = new Map();
    payments.forEach((payment) => {
      const payerName = String(payment.payer_name || "").trim() || "Unnamed payer";
      const payerKey = payerName.toLocaleLowerCase();
      if (!groups.has(payerKey)) {
        groups.set(payerKey, {
          key: payerKey,
          payer_name: payerName,
          payments: [],
          payment_types: new Set(),
          total: 0,
          latest_payment_date: payment.payment_date,
        });
      }

      const group = groups.get(payerKey);
      group.payments.push(payment);
      group.payment_types.add(payment.payment_type);
      group.total += Number(payment.amount || 0);
      if (dayjs(payment.payment_date).isAfter(dayjs(group.latest_payment_date))) {
        group.latest_payment_date = payment.payment_date;
      }
    });

    return Array.from(groups.values()).map((group) => ({
      ...group,
      payment_types: Array.from(group.payment_types).sort((a, b) => a.localeCompare(b)),
    }));
  }, [payments]);

  const visiblePayerGroups = useMemo(() => {
    const query = searchText.trim().toLocaleLowerCase();
    return payerGroups.filter((group) => {
      const matchesType = paymentTypeFilter === "all"
        || group.payments.some((payment) => payment.payment_type === paymentTypeFilter);
      const matchesSearch = !query
        || group.payer_name.toLocaleLowerCase().includes(query)
        || group.payments.some((payment) => [
          payment.payment_type,
          payment.payment_date,
          payment.or_number,
          payment.notes,
        ].some((value) => String(value || "").toLocaleLowerCase().includes(query)));
      return matchesType && matchesSearch;
    });
  }, [payerGroups, paymentTypeFilter, searchText]);

  const selectedPayerGroup = payerGroups.find((group) => group.key === selectedPayerKey);
  const detailPayments = useMemo(() => {
    if (!selectedPayerGroup) return [];
    return selectedPayerGroup.payments.filter((payment) => {
      if (!detailsDateRange?.[0] && !detailsDateRange?.[1]) return true;
      const paymentDate = dayjs(payment.payment_date);
      if (detailsDateRange[0] && paymentDate.isBefore(detailsDateRange[0], "day")) return false;
      if (detailsDateRange[1] && paymentDate.isAfter(detailsDateRange[1], "day")) return false;
      return true;
    });
  }, [selectedPayerGroup, detailsDateRange]);
  const hasDetailsDateRange = Boolean(detailsDateRange?.[0] || detailsDateRange?.[1]);

  useEffect(() => {
    if (detailsOpen && selectedPayerKey !== null && !selectedPayerGroup) {
      setDetailsOpen(false);
    }
  }, [detailsOpen, selectedPayerGroup, selectedPayerKey]);

  const totalCollected = payments.reduce((total, payment) => total + Number(payment.amount || 0), 0);
  const thisMonthTotal = payments.reduce((total, payment) => (
    dayjs(payment.payment_date).isSame(dayjs(), "month")
      ? total + Number(payment.amount || 0)
      : total
  ), 0);
  const visiblePaymentCount = visiblePayerGroups.reduce((total, group) => total + group.payments.length, 0);
  const detailTotal = detailPayments.reduce((total, payment) => total + Number(payment.amount || 0), 0);
  const paymentTypeOptions = paymentTypes.map((type) => ({ value: type, label: type }));

  const openCreateModal = () => {
    setEditingPayment(null);
    setPayerSuggestions([]);
    setSuggestionsError("");
    setActivePaymentTypeField(null);
    form.resetFields();
    form.setFieldsValue({
      payment_date: dayjs(),
      items: [{ payment_type: "", amount: null, notes: "" }],
    });
    setModalOpen(true);
  };

  const openEditModal = (payment) => {
    setEditingPayment(payment);
    setPayerSuggestions([]);
    setSuggestionsError("");
    setActivePaymentTypeField(null);
    form.resetFields();
    form.setFieldsValue({
      payer_name: payment.payer_name,
      payment_date: dayjs(payment.payment_date),
      or_number: payment.or_number,
      items: [{
        payment_type: payment.payment_type,
        amount: Number(payment.amount),
        notes: payment.notes || "",
      }],
    });
    setModalOpen(true);
  };

  const handleSave = async (values) => {
    setSaving(true);
    try {
      const { items } = values;
      const sharedPayload = {
        payer_name: values.payer_name,
        payment_date: values.payment_date.format("YYYY-MM-DD"),
        or_number: values.or_number,
      };
      if (editingPayment) {
        const [item] = items;
        await api.put(`/staff/wharf-payments/${editingPayment.id}`, {
          ...sharedPayload,
          payment_type: item.payment_type,
          amount: Number(item.amount),
          notes: item.notes?.trim() || null,
        });
        message.success("Wharf payment updated.");
      } else {
        await api.post("/staff/wharf-payments", {
          ...sharedPayload,
          items: items.map((item) => ({
            payment_type: item.payment_type,
            amount: Number(item.amount),
            notes: item.notes?.trim() || null,
          })),
        });
        message.success("Wharf payment recorded.");
      }
      setModalOpen(false);
      await fetchPayments();
    } catch (requestError) {
      message.error(requestError.response?.data?.message || "Unable to save the wharf payment.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (payment) => {
    setSaving(true);
    try {
      await api.delete(`/staff/wharf-payments/${payment.id}`);
      message.success("Wharf payment deleted.");
      await fetchPayments();
    } catch (requestError) {
      message.error(requestError.response?.data?.message || "Unable to delete the wharf payment.");
    } finally {
      setSaving(false);
    }
  };

  const openPayerDetails = (group) => {
    setSelectedPayerKey(group.key);
    setDetailsDateRange(null);
    setDetailsOpen(true);
  };

  const columns = [
    {
      title: "PAYER",
      dataIndex: "payer_name",
      key: "payer_name",
      width: 230,
      render: (name) => (
        <div className="wharf-payment-payer">
          <span className="wharf-payment-payer-icon"><UserOutlined /></span>
          <Text strong>{name}</Text>
        </div>
      ),
    },
    {
      title: "PAYMENT TYPES",
      dataIndex: "payment_types",
      key: "payment_types",
      width: 220,
      render: (types, group) => (
        <div className="wharf-payment-group-summary">
          <div className="wharf-payment-group-types">
            {types.slice(0, 2).map((type) => (
              <span className="wharf-payment-type" key={type}>{type}</span>
            ))}
            {types.length > 2 && <span className="wharf-payment-more-types">+{types.length - 2}</span>}
          </div>
          <Text type="secondary">{group.payments.length} {group.payments.length === 1 ? "payment" : "payments"}</Text>
        </div>
      ),
    },
    {
      title: "LAST PAYMENT",
      dataIndex: "latest_payment_date",
      key: "latest_payment_date",
      width: 150,
      render: (date) => date ? dayjs(date).format("MMM D, YYYY") : "—",
    },
    {
      title: "TOTAL PAID",
      dataIndex: "total",
      key: "total",
      width: 170,
      render: (amount) => <strong className="wharf-payment-amount">{formatCurrency(amount)}</strong>,
    },
    {
      title: "ACTIONS",
      key: "actions",
      width: 150,
      render: (_, group) => (
        <Button
          className="wharf-payment-details-button"
          icon={<EyeOutlined />}
          onClick={() => openPayerDetails(group)}
        >
          View details
        </Button>
      ),
    },
  ];

  const detailColumns = [
    {
      title: "PAYMENT TYPE",
      dataIndex: "payment_type",
      key: "payment_type",
      width: 180,
      render: (type) => <span className="wharf-payment-type">{type}</span>,
    },
    {
      title: "PAYMENT DATE",
      dataIndex: "payment_date",
      key: "payment_date",
      width: 140,
      render: (date) => date ? dayjs(date).format("MMM D, YYYY") : "—",
    },
    {
      title: "OR NUMBER",
      dataIndex: "or_number",
      key: "or_number",
      width: 130,
      render: (number) => number || "—",
    },
    {
      title: "AMOUNT",
      dataIndex: "amount",
      key: "amount",
      width: 140,
      render: (amount) => <strong className="wharf-payment-amount">{formatCurrency(amount)}</strong>,
    },
    {
      title: "NOTES",
      dataIndex: "notes",
      key: "notes",
      width: 220,
      render: (notes) => notes || <Text type="secondary">—</Text>,
    },
    {
      title: "ACTIONS",
      key: "actions",
      width: 100,
      render: (_, payment) => (
        <Space size={2}>
          <Tooltip title="Edit payment">
            <Button
              className="wharf-payment-action"
              type="text"
              icon={<EditOutlined />}
              aria-label={`Edit payment ${payment.or_number}`}
              onClick={() => openEditModal(payment)}
            />
          </Tooltip>
          <Popconfirm
            title="Delete this wharf payment?"
            description="This record will be permanently deleted."
            okText="Delete"
            cancelText="Cancel"
            okButtonProps={{ danger: true, loading: saving }}
            placement="topRight"
            onConfirm={() => handleDelete(payment)}
          >
            <Button
              className="wharf-payment-action wharf-payment-action-danger"
              type="text"
              icon={<DeleteOutlined />}
              aria-label={`Delete payment ${payment.or_number}`}
              disabled={saving}
            />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div className="staff-wharf-payments">
      <header className="wharf-payments-heading">
        <div>
          <span className="wharf-payments-eyebrow">PAYMENTS / WHARF</span>
          <Title level={2}>Wharf Payments</Title>
          <Text type="secondary">Record and manage wharf fees, berthing charges, and receipts.</Text>
        </div>
        <Space>
          <Button
            className="wharf-payments-refresh"
            icon={<ReloadOutlined />}
            onClick={fetchPayments}
            loading={loading}
            aria-label="Refresh wharf payments"
          />
          <Button
            className="wharf-payments-create"
            type="primary"
            icon={<PlusOutlined />}
            onClick={openCreateModal}
          >
            Record payment
          </Button>
        </Space>
      </header>

      {error && (
        <Alert
          className="wharf-payments-error"
          type="error"
          showIcon
          message="Wharf payments unavailable"
          description={error}
          action={<Button size="small" onClick={fetchPayments}>Try again</Button>}
        />
      )}

      <section className="wharf-payments-overview" aria-label="Wharf payment summary">
        <Card className="wharf-payments-stat-card">
          <div className="wharf-payments-stat-icon wharf-payments-stat-icon-total"><WalletOutlined /></div>
          <Statistic title="Total recorded" value={totalCollected} formatter={(value) => formatCurrency(value)} />
          <Text type="secondary">Across all recorded wharf fees</Text>
        </Card>
        <Card className="wharf-payments-stat-card">
          <div className="wharf-payments-stat-icon wharf-payments-stat-icon-count"><FileTextOutlined /></div>
          <Statistic title="Payment records" value={payments.length} />
          <Text type="secondary">Receipts in the register</Text>
        </Card>
        <Card className="wharf-payments-stat-card">
          <div className="wharf-payments-stat-icon wharf-payments-stat-icon-month"><CalendarOutlined /></div>
          <Statistic title="Collected this month" value={thisMonthTotal} formatter={(value) => formatCurrency(value)} />
          <Text type="secondary">Payments dated this month</Text>
        </Card>
      </section>

      <section className="wharf-payments-register">
        <div className="wharf-payments-register-heading">
          <div>
            <Title level={4}>Payment register</Title>
            <Text type="secondary">Search payers or payment details; totals include all payments for each payer.</Text>
          </div>
          <span className="wharf-payments-record-count">
            <strong>{visiblePayerGroups.length}</strong> {visiblePayerGroups.length === 1 ? "payer" : "payers"}
            <span> · {visiblePaymentCount} {visiblePaymentCount === 1 ? "payment" : "payments"}</span>
          </span>
        </div>

        <div className="wharf-payments-filters">
          <label className="wharf-payments-search">
            <span>Search payments</span>
            <Input
              allowClear
              value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              prefix={<SearchOutlined />}
              placeholder="Payer, fee type, OR number, or notes"
              aria-label="Search wharf payments"
            />
          </label>
          <label className="wharf-payments-type-filter">
            <span>Payment type</span>
            <Select
              aria-label="Filter by payment type"
              value={paymentTypeFilter}
              onChange={setPaymentTypeFilter}
              options={[
                { value: "all", label: "All payment types" },
                ...paymentTypes.map((type) => ({ value: type, label: type })),
              ]}
            />
          </label>
        </div>

        <Spin spinning={loading}>
          <Table
            className="wharf-payments-table"
            rowKey="key"
            columns={columns}
            dataSource={visiblePayerGroups}
            pagination={{ pageSize: 10, showSizeChanger: false, hideOnSinglePage: true }}
            scroll={{ x: 920 }}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={payerGroups.length ? "No payers match these filters." : "No wharf payments recorded yet."}
                >
                  {!payerGroups.length && (
                    <Button
                      className="wharf-payments-empty-action"
                      type="primary"
                      icon={<PlusOutlined />}
                      onClick={openCreateModal}
                    >
                      Record the first payment
                    </Button>
                  )}
                </Empty>
              ),
            }}
          />
        </Spin>
      </section>

      <Modal
        className="wharf-payment-details-modal"
        title={
          <div className="wharf-payment-details-title">
            <span className="wharf-payment-details-title-icon"><UserOutlined /></span>
            <div>
              <strong>{selectedPayerGroup?.payer_name || "Payer payment details"}</strong>
              <Text type="secondary">Complete payment history for this payer</Text>
            </div>
          </div>
        }
        open={detailsOpen}
        onCancel={() => setDetailsOpen(false)}
        footer={<Button onClick={() => setDetailsOpen(false)}>Close</Button>}
        width={1060}
        destroyOnClose
      >
        {selectedPayerGroup && (
          <>
            <div className="wharf-payment-details-summary">
              <div>
                <span>{hasDetailsDateRange ? "Total in selected range" : "Total paid"}</span>
                <strong>{formatCurrency(detailTotal)}</strong>
              </div>
              <div>
                <span>{hasDetailsDateRange ? "Payments in selected range" : "Payment records"}</span>
                <strong>{detailPayments.length}</strong>
              </div>
            </div>

            <div className="wharf-payment-details-toolbar">
              <div>
                <Title level={4}>Payment history</Title>
                <Text type="secondary">Review, edit, or remove individual payment records.</Text>
              </div>
              <label className="wharf-payment-date-range">
                <span>Filter by payment date</span>
                <DatePicker.RangePicker
                  allowClear
                  value={detailsDateRange}
                  format="MMM D, YYYY"
                  placeholder={["Start date", "End date"]}
                  onChange={setDetailsDateRange}
                />
              </label>
            </div>

            <Table
              className="wharf-payment-details-table"
              rowKey="id"
              columns={detailColumns}
              dataSource={detailPayments}
              pagination={{ pageSize: 8, showSizeChanger: false, hideOnSinglePage: true }}
              scroll={{ x: 910 }}
              locale={{
                emptyText: (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="No payments found in the selected date range."
                  />
                ),
              }}
            />
          </>
        )}
      </Modal>

      <Modal
        className="wharf-payment-form-modal"
        title={
          <div className="wharf-payment-modal-title">
            <span className="wharf-payment-modal-title-icon"><ShopOutlined /></span>
            <div>
              <strong>{editingPayment ? "Edit wharf payment" : "Record wharf payment"}</strong>
              <span>Enter payer, fee, date, and receipt information.</span>
            </div>
          </div>
        }
        open={modalOpen}
        onCancel={() => setModalOpen(false)}
        onOk={() => form.submit()}
        okText={editingPayment ? "Save changes" : "Record payment"}
        cancelText="Cancel"
        confirmLoading={saving}
        destroyOnClose
        width={720}
      >
        <Form form={form} layout="vertical" onFinish={handleSave} className="wharf-payment-form">
          <div className="wharf-payment-form-grid">
            <Form.Item
              label="Payer name"
              name="payer_name"
              extra={suggestionsError || undefined}
              validateStatus={suggestionsError ? "warning" : undefined}
              rules={[{ required: true, whitespace: true, message: "Enter the payer name." }, { max: 255 }]}
            >
              <AutoComplete
                allowClear
                options={payerSuggestions.map((name) => ({ value: name }))}
                filterOption={false}
                placeholder="Start typing a payer name"
              />
            </Form.Item>
            <Form.Item
              label="Payment date"
              name="payment_date"
              rules={[{ required: true, message: "Select the payment date." }]}
            >
              <DatePicker
                format="MMM D, YYYY"
                disabledDate={(date) => date && date.isAfter(dayjs().endOf("day"))}
                style={{ width: "100%" }}
              />
            </Form.Item>
            <Form.Item
              label="OR number"
              name="or_number"
              rules={[{ required: true, whitespace: true, message: "Enter the official receipt number." }, { max: 100 }]}
            >
              <Input maxLength={100} placeholder="Enter receipt number" />
            </Form.Item>
            <section className="wharf-payment-items-section">
              <Form.List name="items">
                {(fields, { add, remove }) => (
                  <>
                    <div className="wharf-payment-items-heading">
                      <div>
                        <strong>Payment types and amounts</strong>
                        <span>Add each fee separately; every type has its own amount.</span>
                      </div>
                      {!editingPayment && (
                        <Button
                          className="wharf-payment-add-item"
                          type="primary"
                          icon={<PlusOutlined />}
                          onClick={() => add({ payment_type: "", amount: null })}
                        >
                          Add payment type
                        </Button>
                      )}
                    </div>
                    <div className="wharf-payment-item-list">
                      {fields.map((field, index) => (
                        <div
                          className="wharf-payment-item-entry"
                          key={field.key}
                        >
                          <div className={`wharf-payment-item-row${fields.length === 1 ? " is-single" : ""}`}>
                            <Form.Item
                              label={index === 0 ? "Payment type" : `Payment type ${index + 1}`}
                              name={[field.name, "payment_type"]}
                              extra={index === 0 && (
                                <span className="wharf-payment-history-hint">
                                  <HistoryOutlined />
                                  Search saved types or enter a new one.
                                </span>
                              )}
                              rules={[
                                { required: true, whitespace: true, message: "Enter a payment type." },
                                { max: 100, message: "Payment types must be 100 characters or fewer." },
                              ]}
                            >
                              <AutoComplete
                                allowClear
                                open={activePaymentTypeField === field.name && paymentTypeOptions.length > 0}
                                onOpenChange={(open) => setActivePaymentTypeField(open ? field.name : null)}
                                onFocus={() => setActivePaymentTypeField(field.name)}
                                onSelect={() => setActivePaymentTypeField(null)}
                                options={paymentTypeOptions}
                                filterOption={(inputValue, option) => option.value.toLowerCase().includes(inputValue.toLowerCase())}
                                placeholder="Search or add a fee type"
                                suffixIcon={<HistoryOutlined />}
                              />
                            </Form.Item>
                            <Form.Item
                              label="Amount"
                              name={[field.name, "amount"]}
                              rules={[{ required: true, message: "Enter this payment type's amount." }]}
                            >
                              <InputNumber min={0.01} max={9999999999.99} precision={2} style={{ width: "100%" }} />
                            </Form.Item>
                            {fields.length > 1 && !editingPayment && (
                              <Button
                                className="wharf-payment-remove-item"
                                type="text"
                                danger
                                icon={<DeleteOutlined />}
                                aria-label={`Remove payment type ${index + 1}`}
                                onClick={() => {
                                  remove(field.name);
                                  setActivePaymentTypeField(null);
                                }}
                              />
                            )}
                          </div>
                          <Form.Item
                            className="wharf-payment-item-notes"
                            label="Notes"
                            name={[field.name, "notes"]}
                          >
                            <TextArea
                              rows={2}
                              maxLength={5000}
                              showCount
                              placeholder="Optional notes for this payment type"
                            />
                          </Form.Item>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </Form.List>
            </section>
          </div>
          {suggestionsLoading && (
            <Text className="wharf-payment-suggestion-status" type="secondary">Finding previous payer names…</Text>
          )}
        </Form>
      </Modal>
    </div>
  );
};

export default StaffWharfPayments;
