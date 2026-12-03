-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1:3308
-- Generation Time: Dec 03, 2026 at 05:30 AM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.0.30

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `laundry_management`
--

-- --------------------------------------------------------

--
-- Table structure for table `customers`
--

CREATE TABLE `customers` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `customer_code` varchar(30) NOT NULL,
  `name` varchar(150) NOT NULL,
  `mobile` varchar(20) NOT NULL,
  `email` varchar(150) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `customers`
--

INSERT INTO `customers` (`id`, `customer_code`, `name`, `mobile`, `email`, `address`, `notes`, `is_active`, `created_at`, `updated_at`) VALUES
(1, '1001', 'Sagar shinde', '858547745', 'sagar867867@gmail.com', 'Belgavi', NULL, 1, '2026-12-01 05:15:13', '2026-12-01 05:15:13'),
(2, 'CUS-00001', 'Vinod Chougule', '7418529632', 'testingcautomat@gmail.com', 'Peeranwadi', NULL, 1, '2026-12-01 05:58:29', '2026-12-01 05:58:29');

-- --------------------------------------------------------

--
-- Table structure for table `orders`
--

CREATE TABLE `orders` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `invoice_no` varchar(40) NOT NULL,
  `customer_id` bigint(20) UNSIGNED NOT NULL,
  `created_by` bigint(20) UNSIGNED NOT NULL,
  `order_date` datetime NOT NULL DEFAULT current_timestamp(),
  `expected_delivery` datetime DEFAULT NULL,
  `delivered_at` datetime DEFAULT NULL,
  `subtotal` decimal(12,2) NOT NULL DEFAULT 0.00,
  `discount_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `tax_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `grand_total` decimal(12,2) NOT NULL DEFAULT 0.00,
  `order_status` enum('RECEIVED','PROCESSING','READY','DELIVERED','CANCELLED') NOT NULL DEFAULT 'RECEIVED',
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `discount_type` enum('NONE','PERCENT','FIXED') NOT NULL DEFAULT 'NONE',
  `discount_value` decimal(12,2) NOT NULL DEFAULT 0.00,
  `tax_rate` decimal(5,2) NOT NULL DEFAULT 0.00,
  `cgst_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `sgst_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `igst_amount` decimal(12,2) NOT NULL DEFAULT 0.00,
  `supply_type` enum('INTRA_STATE','INTER_STATE') NOT NULL DEFAULT 'INTRA_STATE'
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `orders`
--

INSERT INTO `orders` (`id`, `invoice_no`, `customer_id`, `created_by`, `order_date`, `expected_delivery`, `delivered_at`, `subtotal`, `discount_amount`, `tax_amount`, `grand_total`, `order_status`, `notes`, `created_at`, `updated_at`, `discount_type`, `discount_value`, `tax_rate`, `cgst_amount`, `sgst_amount`, `igst_amount`, `supply_type`) VALUES
(1, 'INV-20261201-EF7ED256', 1, 1, '2026-12-01 10:47:07', '2026-12-02 18:00:00', NULL, 60.00, 6.00, 2.70, 56.70, 'PROCESSING', NULL, '2026-12-01 05:17:07', '2026-12-02 05:20:18', 'PERCENT', 10.00, 5.00, 1.35, 1.35, 0.00, 'INTRA_STATE'),
(4, 'INV-20261202-B365209B', 2, 1, '2026-12-02 10:17:48', '2026-12-04 00:00:00', NULL, 340.00, 3.40, 60.59, 397.19, 'RECEIVED', NULL, '2026-12-02 04:47:48', '2026-12-02 04:47:48', 'PERCENT', 1.00, 18.00, 30.30, 30.29, 0.00, 'INTRA_STATE');

-- --------------------------------------------------------

--
-- Table structure for table `order_items`
--

CREATE TABLE `order_items` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `order_id` bigint(20) UNSIGNED NOT NULL,
  `service_id` bigint(20) UNSIGNED NOT NULL,
  `item_name` varchar(150) NOT NULL,
  `billing_type` enum('ITEM','KG') NOT NULL,
  `quantity` decimal(10,2) NOT NULL DEFAULT 0.00,
  `weight_kg` decimal(10,3) NOT NULL DEFAULT 0.000,
  `unit_price` decimal(12,2) NOT NULL,
  `line_total` decimal(12,2) NOT NULL,
  `item_notes` varchar(255) DEFAULT NULL
) ;

--
-- Dumping data for table `order_items`
--

INSERT INTO `order_items` (`id`, `order_id`, `service_id`, `item_name`, `billing_type`, `quantity`, `weight_kg`, `unit_price`, `line_total`, `item_notes`) VALUES
(1, 1, 2, 'Shirt', 'ITEM', 3.00, 0.000, 20.00, 60.00, NULL),
(6, 4, 6, 'Wash & Iron', 'KG', 0.00, 4.000, 60.00, 240.00, NULL),
(7, 4, 3, 'Dry Clean', 'ITEM', 1.00, 0.000, 100.00, 100.00, NULL);

-- --------------------------------------------------------

--
-- Table structure for table `order_status_history`
--

CREATE TABLE `order_status_history` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `order_id` bigint(20) UNSIGNED NOT NULL,
  `old_status` varchar(30) DEFAULT NULL,
  `new_status` varchar(30) NOT NULL,
  `changed_by` bigint(20) UNSIGNED NOT NULL,
  `remarks` varchar(255) DEFAULT NULL,
  `changed_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `order_status_history`
--

INSERT INTO `order_status_history` (`id`, `order_id`, `old_status`, `new_status`, `changed_by`, `remarks`, `changed_at`) VALUES
(1, 1, NULL, 'RECEIVED', 1, 'Order created', '2026-12-01 05:17:07'),
(2, 4, NULL, 'RECEIVED', 1, 'Order created', '2026-12-02 04:47:48'),
(3, 1, 'RECEIVED', 'PROCESSING', 1, 'Washing process started', '2026-12-02 05:20:18');

-- --------------------------------------------------------

--
-- Table structure for table `payments`
--

CREATE TABLE `payments` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `order_id` bigint(20) UNSIGNED NOT NULL,
  `payment_receipt_no` varchar(40) NOT NULL,
  `amount` decimal(12,2) NOT NULL,
  `payment_method` enum('CASH','UPI','CARD','BANK_TRANSFER','OTHER') NOT NULL,
  `transaction_reference` varchar(150) DEFAULT NULL,
  `payment_date` datetime NOT NULL DEFAULT current_timestamp(),
  `received_by` bigint(20) UNSIGNED NOT NULL,
  `notes` varchar(255) DEFAULT NULL
) ;

--
-- Dumping data for table `payments`
--

INSERT INTO `payments` (`id`, `order_id`, `payment_receipt_no`, `amount`, `payment_method`, `transaction_reference`, `payment_date`, `received_by`, `notes`) VALUES
(1, 1, 'PAY-79B2B92D3A5F', 40.00, 'CASH', NULL, '2026-12-01 10:47:07', 1, NULL),
(4, 4, 'PAY-226EDDAB17A1', 100.00, 'CASH', NULL, '2026-12-02 10:17:48', 1, NULL);

-- --------------------------------------------------------

--
-- Table structure for table `services`
--

CREATE TABLE `services` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `category_id` bigint(20) UNSIGNED NOT NULL,
  `service_name` varchar(150) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `services`
--

INSERT INTO `services` (`id`, `category_id`, `service_name`, `description`, `is_active`) VALUES
(1, 1, 'Wash', NULL, 1),
(2, 1, 'Wash & Iron', NULL, 1),
(3, 2, 'Dry Clean', NULL, 1),
(4, 3, 'Iron Only', NULL, 1),
(5, 4, 'Premium Wash', NULL, 1),
(6, 3, 'Wash & Iron', NULL, 1);

-- --------------------------------------------------------

--
-- Table structure for table `service_categories`
--

CREATE TABLE `service_categories` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `category_name` varchar(100) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `service_categories`
--

INSERT INTO `service_categories` (`id`, `category_name`, `description`, `is_active`) VALUES
(1, 'Laundry', NULL, 1),
(2, 'Dry Cleaning', NULL, 1),
(3, 'Ironing', NULL, 1),
(4, 'Premium Care', NULL, 1);

-- --------------------------------------------------------

--
-- Table structure for table `service_rates`
--

CREATE TABLE `service_rates` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `service_id` bigint(20) UNSIGNED NOT NULL,
  `billing_type` enum('ITEM','KG') NOT NULL,
  `rate` decimal(12,2) NOT NULL,
  `effective_from` date NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1
) ;

--
-- Dumping data for table `service_rates`
--

INSERT INTO `service_rates` (`id`, `service_id`, `billing_type`, `rate`, `effective_from`, `is_active`) VALUES
(1, 1, 'KG', 60.00, '2026-11-30', 1),
(2, 2, 'ITEM', 20.00, '2026-11-30', 1),
(3, 2, 'KG', 80.00, '2026-11-30', 1),
(4, 3, 'ITEM', 100.00, '2026-11-30', 1),
(5, 4, 'ITEM', 10.00, '2026-11-30', 1),
(6, 5, 'KG', 100.00, '2026-11-30', 1),
(7, 1, 'ITEM', 30.00, '2026-12-01', 1),
(8, 5, 'KG', 50.00, '2026-12-01', 1),
(9, 5, 'ITEM', 40.00, '2026-12-01', 1),
(10, 6, 'ITEM', 40.00, '2026-12-01', 0),
(11, 6, 'KG', 60.00, '2026-12-01', 1);

-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `id` bigint(20) UNSIGNED NOT NULL,
  `name` varchar(100) NOT NULL,
  `username` varchar(50) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role` enum('ADMIN','MANAGER','STAFF','CASHIER') NOT NULL DEFAULT 'STAFF',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Dumping data for table `users`
--

INSERT INTO `users` (`id`, `name`, `username`, `password_hash`, `role`, `is_active`, `created_at`) VALUES
(1, 'Admin', 'admin', '$2b$12$/O1e8wwn/5bT7hNI28489OClJt/3o59BJNxRwk.fAvNzayn.pk0Y6', 'ADMIN', 1, '2026-11-30 10:50:16');

--
-- Indexes for dumped tables
--

--
-- Indexes for table `customers`
--
ALTER TABLE `customers`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `customer_code` (`customer_code`),
  ADD KEY `idx_customer_mobile` (`mobile`),
  ADD KEY `idx_customer_name` (`name`);

--
-- Indexes for table `orders`
--
ALTER TABLE `orders`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `invoice_no` (`invoice_no`),
  ADD KEY `fk_order_user` (`created_by`),
  ADD KEY `idx_order_customer` (`customer_id`),
  ADD KEY `idx_order_date` (`order_date`),
  ADD KEY `idx_order_status` (`order_status`),
  ADD KEY `idx_orders_invoice` (`invoice_no`);

--
-- Indexes for table `order_items`
--
ALTER TABLE `order_items`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_item_service` (`service_id`),
  ADD KEY `idx_order_items_order` (`order_id`);

--
-- Indexes for table `order_status_history`
--
ALTER TABLE `order_status_history`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_history_user` (`changed_by`),
  ADD KEY `idx_history_order` (`order_id`);

--
-- Indexes for table `payments`
--
ALTER TABLE `payments`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `payment_receipt_no` (`payment_receipt_no`),
  ADD KEY `fk_payment_user` (`received_by`),
  ADD KEY `idx_payment_order` (`order_id`),
  ADD KEY `idx_payment_date` (`payment_date`),
  ADD KEY `idx_payments_order_date` (`order_id`,`payment_date`);

--
-- Indexes for table `services`
--
ALTER TABLE `services`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_service_category` (`category_id`);

--
-- Indexes for table `service_categories`
--
ALTER TABLE `service_categories`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `category_name` (`category_name`);

--
-- Indexes for table `service_rates`
--
ALTER TABLE `service_rates`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_service_rate` (`service_id`,`billing_type`,`is_active`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `username` (`username`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `customers`
--
ALTER TABLE `customers`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=3;

--
-- AUTO_INCREMENT for table `orders`
--
ALTER TABLE `orders`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `order_items`
--
ALTER TABLE `order_items`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `order_status_history`
--
ALTER TABLE `order_status_history`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=4;

--
-- AUTO_INCREMENT for table `payments`
--
ALTER TABLE `payments`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `services`
--
ALTER TABLE `services`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `service_categories`
--
ALTER TABLE `service_categories`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=5;

--
-- AUTO_INCREMENT for table `service_rates`
--
ALTER TABLE `service_rates`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=2;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `orders`
--
ALTER TABLE `orders`
  ADD CONSTRAINT `fk_order_customer` FOREIGN KEY (`customer_id`) REFERENCES `customers` (`id`),
  ADD CONSTRAINT `fk_order_user` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`);

--
-- Constraints for table `order_items`
--
ALTER TABLE `order_items`
  ADD CONSTRAINT `fk_item_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`),
  ADD CONSTRAINT `fk_item_service` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`);

--
-- Constraints for table `order_status_history`
--
ALTER TABLE `order_status_history`
  ADD CONSTRAINT `fk_history_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`),
  ADD CONSTRAINT `fk_history_user` FOREIGN KEY (`changed_by`) REFERENCES `users` (`id`);

--
-- Constraints for table `payments`
--
ALTER TABLE `payments`
  ADD CONSTRAINT `fk_payment_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`),
  ADD CONSTRAINT `fk_payment_user` FOREIGN KEY (`received_by`) REFERENCES `users` (`id`);

--
-- Constraints for table `services`
--
ALTER TABLE `services`
  ADD CONSTRAINT `fk_service_category` FOREIGN KEY (`category_id`) REFERENCES `service_categories` (`id`);

--
-- Constraints for table `service_rates`
--
ALTER TABLE `service_rates`
  ADD CONSTRAINT `fk_rate_service` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`);
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
