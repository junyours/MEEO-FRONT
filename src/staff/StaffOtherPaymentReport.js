import React, { useCallback, useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import {
  Alert,
  Avatar,
  Button,
  Empty,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Progress,
  Radio,
  Select,
  Space,
  Spin,
  Table,
  Tag,
  Tooltip,
  Typography,
  message,
} from "antd";
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  FileTextOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  ShopOutlined,
  UserOutlined,
} from "@ant-design/icons";
import api from "../Api";
import "./StaffOtherPaymentReport.css";

const { Text, Title } = Typography;

const payerTypes = [
  { value: "Walk in Vendor", label: "Walk-in" },
  { value: "Driver", label: "Driver" },
];

const paymentTypes = [
  { value: "certification", label: "Certification" },
  { value: "special_permit", label: "Special Permit" },
  { value: "rental_fee", label: "Rental Fee" },
  { value: "electricity", label: "Electricity" },
];

const paymentTypePresentation = {
  certification: { icon: <SafetyCertificateOutlined />, color: "#158078" },
  special_permit: { icon: <FileTextOutlined />, color: "#b26722" },
  rental_fee: { icon: <ShopOutlined />, color: "#386e9b" },
  electricity: { icon: <FileTextOutlined />, color: "#77619a" },
};

const formatCurrency = (amount) => new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
}).format(Number(amount) || 0);

const getPaymentStatus = (status) => {
  const normalized = String(status || "").toLowerCase();
  if (normalized === "paid") return "Paid";
  if (normalized === "void") return "Void";
  return status || "Unknown";
};

const StaffOtherPaymentReport = () => {
  const currentYear = dayjs().year();
  const [year, setYear] = useState(currentYear);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchText, setSearchText] = useState("");
  const [payerType, setPayerType] = useState("all");
  const [paymentType, setPaymentType] = useState("all");
  const [paymentStatus, setPaymentStatus] = useState("all");
  const [selectedPayerId, setSelectedPayerId] = useState(null);
  const [detailDateRange, setDetailDateRange] = useState(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState(null);
  const [savingPayment, setSavingPayment] = useState(false);
  const [paymentForm] = Form.useForm();

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { data } = await api.get("/vendor-other-payments/staff/payer-report", {
        params: { year },
      });
      if (!Array.isArray(data?.payments)) {
        throw new Error("The payment report returned an unexpected response.");
      }
      setPayments(data.payments);
    } catch (requestError) {
      setPayments([]);
      setError(requestError.response?.data?.message || requestError.message || "Unable to load Walk-in and Driver payment records.");
    } finally {
      setLoading(false);
    }
  }, [year]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const summaryByType = useMemo(() => paymentTypes.reduce((result, type) => {
    const typePayments = payments.filter((payment) => (
      payment.payment_type === type.value && payment.status === "paid"
    ));
    result[type.value] = {
      count: typePayments.length,
      amount: typePayments.reduce((total, payment) => total + Number(payment.amount || 0), 0),
      nonPaidCount: payments.filter((payment) => (
        payment.payment_type === type.value && payment.status !== "paid"
      )).length,
    };
    return result;
  }, {}), [payments]);

  const paidTotal = payments.reduce((total, payment) => (
    payment.status === "paid" ? total + Number(payment.amount || 0) : total
  ), 0);
  const paidCount = payments.filter((payment) => payment.status === "paid").length;
  const filteredPayments = useMemo(() => {
    const query = searchText.trim().toLocaleLowerCase();
    return payments.filter((payment) => {
      const matchesPayerType = payerType === "all" || payment.payer_type === payerType;
      const matchesPaymentType = paymentType === "all" || payment.payment_type === paymentType;
      const matchesStatus = paymentStatus === "all" || payment.status === paymentStatus;
      const payerLabel = payerTypes.find((type) => type.value === payment.payer_type)?.label;
      const paymentLabel = paymentTypes.find((type) => type.value === payment.payment_type)?.label;
      const searchValues = [
        payment.payer_name,
        payment.payer_type,
        payerLabel,
        payment.or_number,
        payment.payment_type,
        paymentLabel,
      ];
      const matchesSearch = !query
        || searchValues.some((value) => String(value || "").toLocaleLowerCase().includes(query));
      return matchesPayerType && matchesPaymentType && matchesStatus && matchesSearch;
    });
  }, [payerType, paymentStatus, paymentType, payments, searchText]);

  const groupedPayments = useMemo(() => {
    const groups = new Map();
    filteredPayments.forEach((payment) => {
      const payerName = String(payment.payer_name || "").trim();
      const groupKey = payerName ? payerName.toLocaleLowerCase() : `unnamed|${payment.id}`;
      const group = groups.get(groupKey) || {
        id: groupKey,
        payer_name: payerName || "Name not recorded",
        payer_type: payment.payer_type,
        payments: [],
        amount: 0,
      };
      if (group.payer_type !== payment.payer_type) {
        group.payer_type = "Multiple payer types";
      }
      group.payments.push(payment);
      group.amount += Number(payment.amount || 0);
      groups.set(groupKey, group);
    });
    return Array.from(groups.values());
  }, [filteredPayments]);

  const selectedPayer = groupedPayments.find((payer) => payer.id === selectedPayerId) || null;
  const selectedPayerPayments = useMemo(() => {
    if (!selectedPayer) return [];
    const [startDate, endDate] = detailDateRange || [];
    return selectedPayer.payments.filter((payment) => {
      const paymentDate = dayjs(payment.payment_date);
      if (startDate && paymentDate.isBefore(startDate, "day")) return false;
      if (endDate && paymentDate.isAfter(endDate, "day")) return false;
      return true;
    });
  }, [detailDateRange, selectedPayer]);
  const selectedPayerTotal = selectedPayerPayments.reduce(
    (total, payment) => total + Number(payment.amount || 0),
    0,
  );
  const hasDetailDateRange = Boolean(detailDateRange?.[0] || detailDateRange?.[1]);
  const formPayerType = Form.useWatch("payer_type", paymentForm) || "Walk in Vendor";
  const availablePaymentTypes = paymentTypes.filter((type) => (
    formPayerType === "Driver"
      ? type.value === "certification"
      : true
  ));

  useEffect(() => {
    if (selectedPayerId && !selectedPayer) {
      setSelectedPayerId(null);
    }
  }, [selectedPayer, selectedPayerId]);

  const openCreatePayment = () => {
    setEditingPayment(null);
    paymentForm.resetFields();
    const defaultPayerType = selectedPayer?.payer_type === "Driver" ? "Driver" : "Walk in Vendor";
    paymentForm.setFieldsValue({
      payer_name: selectedPayer?.payer_name === "Name not recorded" ? "" : selectedPayer?.payer_name || "",
      payer_type: defaultPayerType,
      payment_type: defaultPayerType === "Driver" ? "certification" : "special_permit",
      payment_date: dayjs().year(year),
      amount: undefined,
      or_number: "",
      status: "paid",
    });
    setPaymentModalOpen(true);
  };

  const openEditPayment = (payment) => {
    setEditingPayment(payment);
    paymentForm.resetFields();
    paymentForm.setFieldsValue({
      ...payment,
      amount: Number(payment.amount),
      payment_date: dayjs(payment.payment_date),
    });
    setPaymentModalOpen(true);
  };

  const handleSavePayment = async (values) => {
    setSavingPayment(true);
    try {
      const payload = {
        ...values,
        amount: Number(values.amount),
        payment_date: values.payment_date.format("YYYY-MM-DD"),
      };
      if (editingPayment) {
        await api.put(`/vendor-other-payments/staff/payments/${editingPayment.id}`, payload);
        message.success("Payment updated successfully.");
      } else {
        await api.post("/vendor-other-payments/staff/payments", { payments: [payload] });
        message.success("Payment added successfully.");
      }
      setPaymentModalOpen(false);
      await fetchReport();
    } catch (requestError) {
      message.error(requestError.response?.data?.message || "Unable to save this payment.");
    } finally {
      setSavingPayment(false);
    }
  };

  const handleDeletePayment = async (payment) => {
    setSavingPayment(true);
    try {
      await api.delete(`/vendor-other-payments/staff/payments/${payment.id}`);
      message.success("Payment permanently deleted.");
      await fetchReport();
    } catch (requestError) {
      message.error(requestError.response?.data?.message || "Unable to delete this payment.");
    } finally {
      setSavingPayment(false);
    }
  };

  const columns = [
    {
      title: "PAYER",
      dataIndex: "payer_name",
      key: "payer",
      fixed: "left",
      width: 240,
      render: (name, payer) => (
        <div className="vendor-payment-report-vendor">
          <Avatar className="vendor-payment-report-payer-avatar" icon={<UserOutlined />} />
          <div className="vendor-payment-report-payer-info">
            <Text strong>{name || "Name not recorded"}</Text>
            <Text type="secondary">{payerTypes.find((type) => type.value === payer.payer_type)?.label || payer.payer_type}</Text>
          </div>
        </div>
      ),
    },
    {
      title: "PAYMENTS",
      dataIndex: "payments",
      key: "payments",
      width: 140,
      render: (payerPayments) => (
        <span className="vendor-payment-report-payment-count">
          <FileTextOutlined />
          {payerPayments.length} {payerPayments.length === 1 ? "payment" : "payments"}
        </span>
      ),
    },
    {
      title: "TOTAL AMOUNT",
      dataIndex: "amount",
      key: "amount",
      width: 170,
      render: (amount) => <strong className="vendor-payment-report-total">{formatCurrency(amount)}</strong>,
    },
    {
      title: "DETAILS",
      key: "details",
      width: 140,
      render: (_, payer) => (
        <Button
          className="vendor-payment-report-details-button"
          icon={<EyeOutlined />}
          onClick={() => {
            setDetailDateRange(null);
            setSelectedPayerId(payer.id);
          }}
        >
          View details
        </Button>
      ),
    },
  ];

  const detailColumns = [
    {
      title: "PAYMENT CATEGORY",
      dataIndex: "payment_type",
      key: "payment_type",
      width: 160,
      render: (type) => (
        <span className="vendor-payment-report-category">
          <span aria-hidden="true">{paymentTypePresentation[type]?.icon || <FileTextOutlined />}</span>
          {paymentTypes.find((item) => item.value === type)?.label || type}
        </span>
      ),
    },
    {
      title: "AMOUNT",
      dataIndex: "amount",
      key: "amount",
      width: 130,
      render: (amount) => <strong className="vendor-payment-report-detail-amount">{formatCurrency(amount)}</strong>,
    },
    {
      title: "OR NUMBER",
      dataIndex: "or_number",
      key: "or_number",
      width: 140,
      render: (orNumber) => orNumber || "—",
    },
    {
      title: "PAYMENT DATE",
      dataIndex: "payment_date",
      key: "payment_date",
      width: 145,
      render: (date) => date ? dayjs(date).format("MMM D, YYYY") : "—",
    },
    {
      title: "STATUS",
      dataIndex: "status",
      key: "status",
      width: 110,
      render: (status) => (
        <Tag color={status === "paid" ? "success" : status === "void" ? "error" : "default"}>
          {status === "paid" ? <CheckCircleOutlined /> : <ClockCircleOutlined />}
          {" "}{getPaymentStatus(status)}
        </Tag>
      ),
    },
    {
      title: "ACTIONS",
      key: "actions",
      fixed: "right",
      width: 120,
      render: (_, payment) => (
        <Space size={2}>
          <Tooltip title="Edit payment">
            <Button
              className="vendor-payment-report-row-action"
              type="text"
              icon={<EditOutlined />}
              aria-label={`Edit payment ${payment.or_number || payment.id}`}
              onClick={() => openEditPayment(payment)}
              disabled={savingPayment}
            />
          </Tooltip>
          <Tooltip title="Permanently delete payment">
            <Popconfirm
              title="Permanently delete this payment?"
              description="This action cannot be undone."
              okText="Delete"
              cancelText="Cancel"
              okButtonProps={{ danger: true, loading: savingPayment }}
              placement="topRight"
              onConfirm={() => handleDeletePayment(payment)}
            >
              <Button
                className="vendor-payment-report-row-action vendor-payment-report-row-action-danger"
                type="text"
                icon={<DeleteOutlined />}
                aria-label={`Delete payment ${payment.or_number || payment.id}`}
                disabled={savingPayment}
              />
            </Popconfirm>
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <div className="staff-vendor-payment-report">
      <header className="vendor-payment-report-heading">
        <div>
          <span className="vendor-payment-report-eyebrow">REPORTS / OTHER PAYERS</span>
          <Title level={2}>Walk-in &amp; Driver payment report</Title>
          <Text type="secondary">Review walk-in sales and driver certification payments, receipts, and collection totals.</Text>
        </div>
        <div className="vendor-payment-report-year-picker">
          <Text>Payment year</Text>
          <Select
            aria-label="Payment year"
            value={year}
            onChange={setYear}
            options={Array.from({ length: Math.min(10, currentYear - 1899) }, (_, index) => ({
              value: currentYear - index,
              label: String(currentYear - index),
            }))}
          />
          <Button icon={<ReloadOutlined />} onClick={fetchReport} loading={loading} aria-label="Refresh report" />
        </div>
      </header>

      {error && (
        <Alert
          className="vendor-payment-report-error"
          type="error"
          showIcon
          message="Report unavailable"
          description={error}
          action={<Button size="small" onClick={fetchReport}>Try again</Button>}
        />
      )}

      <Spin spinning={loading}>
        <section className="vendor-payment-report-summary" aria-label={`${year} Walk-in and Driver collection summary`}>
          <div className="vendor-payment-report-summary-heading">
            <div>
              <span>OTHER PAYER COLLECTIONS</span>
              <strong>{year}</strong>
            </div>
            <Text type="secondary">{paidCount} paid records · {formatCurrency(paidTotal)} collected</Text>
          </div>
          {paymentTypes.map((type) => {
            const summary = summaryByType[type.value];
            const allTypeRecords = summary.count + summary.nonPaidCount;
            const percentPaid = allTypeRecords ? Math.round((summary.count / allTypeRecords) * 100) : 0;
            return (
              <div
                className={`vendor-payment-report-stat vendor-payment-report-stat-${type.value}`}
                key={type.value}
                style={{ "--report-accent": paymentTypePresentation[type.value].color }}
              >
                <div className="vendor-payment-report-stat-heading">
                  <span className="vendor-payment-report-stat-icon" aria-hidden="true">
                    {paymentTypePresentation[type.value].icon}
                  </span>
                  <Text type="secondary">{type.label}</Text>
                </div>
                <div className="vendor-payment-report-stat-value">
                  <strong>{formatCurrency(summary.amount)}</strong>
                  <span>collected</span>
                </div>
                <Progress
                  className="vendor-payment-report-progress"
                  percent={percentPaid}
                  showInfo={false}
                  strokeColor={paymentTypePresentation[type.value].color}
                  trailColor="#e9eef0"
                  size="small"
                />
                <div className="vendor-payment-report-stat-foot">
                  <span>{summary.count} paid</span>
                  <span>{summary.nonPaidCount} not paid</span>
                </div>
              </div>
            );
          })}
        </section>

        <section className="vendor-payment-report-table-section">
          <div className="vendor-payment-report-table-heading">
            <div>
              <Title level={4}>Payment transactions</Title>
              <Text type="secondary">
                {payments.length} records for Walk-in and Driver payers in {year}.
              </Text>
            </div>
            <span className="vendor-payment-report-result-count">
              <strong>{groupedPayments.length}</strong> {groupedPayments.length === 1 ? "payer" : "payers"} shown
            </span>
          </div>

          <div className="vendor-payment-report-filters">
            <label className="vendor-payment-report-search">
              <span>Search payments</span>
              <Input
                allowClear
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                prefix={<SearchOutlined />}
                placeholder="Search payer or OR number"
                aria-label="Search payer name or OR number"
              />
            </label>
            <label className="vendor-payment-report-filter-control">
              <span>Payer type</span>
              <Select
                aria-label="Filter by payer type"
                value={payerType}
                onChange={setPayerType}
                options={[{ value: "all", label: "All payer types" }, ...payerTypes]}
              />
            </label>
            <label className="vendor-payment-report-filter-control">
              <span>Payment category</span>
              <Select
                aria-label="Filter by payment category"
                value={paymentType}
                onChange={setPaymentType}
                options={[{ value: "all", label: "All categories" }, ...paymentTypes]}
              />
            </label>
            <div className="vendor-payment-report-filter-control vendor-payment-report-status-filter">
              <span>Payment status</span>
              <Radio.Group
                aria-label="Filter payment status"
                value={paymentStatus}
                optionType="button"
                buttonStyle="solid"
                onChange={(event) => setPaymentStatus(event.target.value)}
                options={[
                  { value: "all", label: "All" },
                  { value: "paid", label: "Paid" },
                  { value: "void", label: "Void" },
                ]}
              />
            </div>
          </div>

          <Table
            className="vendor-payment-report-table"
            rowKey="id"
            columns={columns}
            dataSource={groupedPayments}
            pagination={{ pageSize: 12, showSizeChanger: false, hideOnSinglePage: true }}
            scroll={{ x: 690 }}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description="No payments match these filters."
                />
              ),
            }}
          />
        </section>
      </Spin>

      <Modal
        className="vendor-payment-report-detail-modal"
        title={selectedPayer && (
          <div className="vendor-payment-report-modal-title">
            <Avatar icon={<UserOutlined />} />
            <div>
              <strong>{selectedPayer.payer_name || "Payer"}</strong>
              <span>Payment history</span>
            </div>
          </div>
        )}
        open={Boolean(selectedPayer)}
        onCancel={() => {
          setSelectedPayerId(null);
          setDetailDateRange(null);
        }}
        footer={
          <Button
            onClick={() => {
              setSelectedPayerId(null);
              setDetailDateRange(null);
            }}
          >
            Close
          </Button>
        }
        width={1000}
        destroyOnClose
      >
        {selectedPayer && (
          <>
            <div className="vendor-payment-report-modal-summary">
              <div className="vendor-payment-report-modal-payer-type">
                {payerTypes.find((type) => type.value === selectedPayer.payer_type)?.label || selectedPayer.payer_type}
                {" · "}{hasDetailDateRange ? "Filtered by selected payment dates" : `All matching transactions for ${year}`}
              </div>
              <div className="vendor-payment-report-modal-stat">
                <span>PAYMENTS</span>
                <strong>{selectedPayerPayments.length}</strong>
              </div>
              <div className="vendor-payment-report-modal-stat vendor-payment-report-modal-stat-total">
                <span>{hasDetailDateRange ? "TOTAL IN RANGE" : "COMBINED TOTAL"}</span>
                <strong>{formatCurrency(selectedPayerTotal)}</strong>
              </div>
              <Button
                className="vendor-payment-report-add-button"
                type="primary"
                icon={<PlusOutlined />}
                onClick={openCreatePayment}
              >
                Add payment
              </Button>
            </div>
            <div className="vendor-payment-report-detail-toolbar">
              <div>
                <strong>Payment history</strong>
                <span>Filter this payer’s transactions by payment date.</span>
              </div>
              <label className="vendor-payment-report-date-range">
                <span>Date range</span>
                <DatePicker.RangePicker
                  allowClear
                  value={detailDateRange}
                  format="MMM D, YYYY"
                  placeholder={["Start date", "End date"]}
                  disabledDate={(date) => date && date.isAfter(dayjs().endOf("day"))}
                  onChange={setDetailDateRange}
                />
              </label>
            </div>
            <Table
              className="vendor-payment-report-table vendor-payment-report-detail-table"
              rowKey="id"
              columns={detailColumns}
              dataSource={selectedPayerPayments}
              pagination={{ pageSize: 8, showSizeChanger: false, hideOnSinglePage: true }}
              scroll={{ x: 805 }}
              size="small"
              locale={{
                emptyText: (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="No transactions found in the selected date range."
                  />
                ),
              }}
            />
          </>
        )}
      </Modal>

      <Modal
        className="vendor-payment-report-edit-modal"
        title={editingPayment ? "Edit payment" : "Add payment"}
        open={paymentModalOpen}
        onCancel={() => setPaymentModalOpen(false)}
        onOk={() => paymentForm.submit()}
        okText={editingPayment ? "Save changes" : "Add payment"}
        cancelText="Cancel"
        confirmLoading={savingPayment}
        destroyOnClose
      >
        <Form
          form={paymentForm}
          layout="vertical"
          onFinish={handleSavePayment}
          className="vendor-payment-report-edit-form"
        >
          <div className="vendor-payment-report-form-grid">
            <Form.Item
              label="Payer name"
              name="payer_name"
              rules={[{ required: true, whitespace: true, message: "Enter the payer name." }, { max: 255 }]}
            >
              <Input maxLength={255} placeholder="Enter payer name" />
            </Form.Item>
            <Form.Item
              label="Payer type"
              name="payer_type"
              rules={[{ required: true, message: "Select a payer type." }]}
            >
              <Select
                options={payerTypes.map((type) => ({ value: type.value, label: type.label }))}
              />
            </Form.Item>
            <Form.Item
              label="Payment category"
              name="payment_type"
              extra="Certification is available for Drivers and Walk-in payers; other categories are for Walk-in payers."
              rules={[{ required: true, message: "Select a payment category." }]}
            >
              <Select
                options={availablePaymentTypes.map((type) => ({ value: type.value, label: type.label }))}
              />
            </Form.Item>
            <Form.Item
              label="Amount"
              name="amount"
              rules={[{ required: true, message: "Enter the payment amount." }]}
            >
              <InputNumber min={0.01} max={9999999999.99} precision={2} style={{ width: "100%" }} />
            </Form.Item>
            <Form.Item
              label="OR number"
              name="or_number"
              rules={[{ required: true, whitespace: true, message: "Enter the OR number." }, { max: 100 }]}
            >
              <Input maxLength={100} placeholder="Enter receipt number" />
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
            {editingPayment && (
              <Form.Item
                label="Status"
                name="status"
                rules={[{ required: true, message: "Select a payment status." }]}
              >
                <Select
                  options={[
                    { value: "paid", label: "Paid" },
                    { value: "void", label: "Void" },
                  ]}
                />
              </Form.Item>
            )}
          </div>
        </Form>
      </Modal>
    </div>
  );
};

export default StaffOtherPaymentReport;
